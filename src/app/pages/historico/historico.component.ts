import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../services/api.service';

@Component({
  selector: 'app-historico',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './historico.component.html',
  styleUrl: './historico.component.scss',
})
export class HistoricoComponent implements OnInit {
  datasets: any[] = [];
  uploading = false;
  dragOver = false;
  result: any = null;
  error: string | null = null;

  constructor(private api: ApiService) {}

  ngOnInit(): void { this.loadDatasets(); }

  loadDatasets(): void {
    this.api.getDatasets().subscribe({
      next: (r) => this.datasets = r.datasets,
    });
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files?.length) this.upload(input.files[0]);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragOver = false;
    if (event.dataTransfer?.files.length) this.upload(event.dataTransfer.files[0]);
  }

  onDragOver(event: DragEvent): void { event.preventDefault(); this.dragOver = true; }
  onDragLeave(): void { this.dragOver = false; }

  upload(file: File): void {
    this.error = null; this.result = null;
    if (!file.name.endsWith('.csv')) {
      this.error = 'El archivo debe ser formato CSV (.csv)';
      return;
    }
    this.uploading = true;
    this.api.uploadHistorical(file).subscribe({
      next: (r) => { this.result = r; this.uploading = false; this.loadDatasets(); },
      error: (e) => { this.error = e.error?.detail ?? 'Error al subir el archivo.'; this.uploading = false; },
    });
  }

  formatDate(ts: string): string {
    return new Date(ts).toLocaleString('es-ES', { day:'2-digit', month:'2-digit', year:'2-digit', hour:'2-digit', minute:'2-digit' });
  }
}
