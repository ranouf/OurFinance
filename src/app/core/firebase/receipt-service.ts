import type { FirebaseApp } from 'firebase/app';
import type { User } from 'firebase/auth';
import { collection, getDocs, getFirestore, type DocumentData, type QuerySnapshot } from 'firebase/firestore';

export interface Receipt { readonly id: string; readonly format: 'jpg' | 'png'; readonly ownerId: string; }

export interface ReceiptRepository {
  list(app: FirebaseApp, groupId: string, expenseId: string): Promise<QuerySnapshot<DocumentData>>;
}

/** Drawing decoded pixels to a fresh canvas removes EXIF, text chunks and other source metadata. */
async function withoutImageMetadata(file: File): Promise<File> {
  let image: ImageBitmap;
  try { image = await createImageBitmap(file); }
  catch { throw new Error('receiptInvalidImage'); }
  try {
    if (!image.width || !image.height || image.width > 8192 || image.height > 8192 || image.width * image.height > 24_000_000) {
      throw new Error('receiptInvalidImage');
    }
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('receiptInvalidImage');
    context.drawImage(image, 0, 0);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, file.type, 0.92));
    if (!blob || blob.type !== file.type) throw new Error('receiptInvalidImage');
    if (blob.size > 2_000_000) throw new Error('receiptTooLarge');
    return new File([blob], file.name, { type: file.type });
  } finally { image.close(); }
}

const firestoreReceiptRepository: ReceiptRepository = {
  list: (app, groupId, expenseId) => getDocs(collection(getFirestore(app), 'groups', groupId, 'expenses', expenseId, 'attachments')),
};

export class ReceiptService {
  constructor(private readonly app: FirebaseApp, private readonly workerUrl: string,
    private readonly repository: ReceiptRepository = firestoreReceiptRepository,
    private readonly transport: typeof fetch = (...args) => fetch(...args)) {}

  async list(groupId: string, expenseId: string): Promise<Receipt[]> {
    const snapshot = await this.repository.list(this.app, groupId, expenseId);
    return snapshot.docs.filter(item => item.data()['status'] === 'active').map(item => ({ id: item.id, format: item.data()['format'] === 'jpg' ? 'jpg' : 'png', ownerId: String(item.data()['ownerId'] ?? '') }));
  }

  async upload(user: User, groupId: string, expenseId: string, file: File): Promise<void> {
    if (!user.emailVerified) throw new Error('Adresse courriel non confirmée');
    if (!['image/png', 'image/jpeg'].includes(file.type)) throw new Error('Choisissez une image PNG ou JPEG.');
    if (file.size > 2_000_000) throw new Error('Image trop volumineuse (maximum 2 Mo).');
    await this.request(user, groupId, expenseId, '', 'POST', await withoutImageMetadata(file));
  }

  async read(user: User, groupId: string, expenseId: string, receiptId: string): Promise<Blob> {
    return this.request(user, groupId, expenseId, receiptId, 'GET') as Promise<Blob>;
  }

  async remove(user: User, groupId: string, expenseId: string, receiptId: string): Promise<void> {
    await this.request(user, groupId, expenseId, receiptId, 'DELETE');
  }

  private async request(user: User, groupId: string, expenseId: string, receiptId: string, method: 'POST' | 'GET' | 'DELETE', file?: File): Promise<Blob | void> {
    const url = new URL(`/groups/${encodeURIComponent(groupId)}/expenses/${encodeURIComponent(expenseId)}/attachments${receiptId ? `/${encodeURIComponent(receiptId)}` : ''}`, this.workerUrl);
    if (url.protocol !== 'https:') throw new Error('URL Worker non sécurisée');
    const response = await this.transport(url, { method, headers: { Authorization: `Bearer ${await user.getIdToken()}`, ...(file ? { 'Content-Type': file.type } : {}) }, body: file });
    if (!response.ok) throw new Error(response.status === 503 ? 'Reçus désactivés sur cet environnement' : `Reçu indisponible (HTTP ${response.status})`);
    if (method === 'GET') return response.blob();
  }
}
