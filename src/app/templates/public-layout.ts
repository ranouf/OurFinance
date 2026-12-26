import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { provideOurFinanceIcons } from '../shared/icons/lucide-icons';

@Component({
  selector: 'app-public-layout',
  imports: [RouterOutlet],
  providers: [provideOurFinanceIcons()],
  templateUrl: './public-layout.html',
  styleUrl: './public-layout.css',
})
export class PublicLayout {}
