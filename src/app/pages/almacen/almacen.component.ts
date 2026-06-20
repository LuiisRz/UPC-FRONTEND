import {
  Component, OnInit, OnDestroy, AfterViewInit,
  ElementRef, ViewChild, NgZone,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { interval, Subscription } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import { ApiService } from '../../services/api.service';

// ── Dimensiones del canvas (px) ───────────────────────────
const RACK_W    = 56;   // ancho de cada columna de rack
const SHELF_H   = 22;   // alto de cada slot de estante
const CORRIDOR  = 20;   // ancho del corredor entre grupos
const MAX_SH    = 20;   // máximo de estantes por pasillo
const HEADER_H  = 52;   // área superior para etiquetas de pasillo
const LEFT_M    = 52;   // margen izquierdo (números de estante)
const RIGHT_M   = 28;   // margen derecho
const TOP_M     = 20;   // margen superior (regla horizontal)
const BOTTOM_M  = 48;   // margen inferior (zona recepción/despacho)

// Agrupación de pasillos (como en el Excel):
// A sola | B+C juntos | D+E juntos | F sola
const GROUPS = [
  { aisles: ['A'],    label: 'R6'   },
  { aisles: ['B','C'], label: 'R5 / R4' },
  { aisles: ['D','E'], label: 'R3 / R2' },
  { aisles: ['F'],    label: 'R1'   },
];

// Máximo de estantes reales por pasillo (del mockup)
const AISLE_MAX: Record<string, number> = {
  A: 16, B: 12, C: 12, D: 12, E: 16, F: 16,
};

// Calcula X inicial de cada pasillo en el canvas
function buildAisleX(): Record<string, number> {
  const map: Record<string, number> = {};
  let x = LEFT_M;
  GROUPS.forEach((g, gi) => {
    if (gi > 0) x += CORRIDOR;
    g.aisles.forEach(a => { map[a] = x; x += RACK_W; });
  });
  return map;
}
const AISLE_X = buildAisleX();

// Ancho total del área de racks
const RACKS_TOTAL_W = LEFT_M + 6 * RACK_W + 3 * CORRIDOR + RIGHT_M;
// Alto total del canvas
const CANVAS_H = TOP_M + HEADER_H + MAX_SH * SHELF_H + BOTTOM_M;

export interface OperatorLocation {
  id: number; badge: string; name: string;
  status: 'available' | 'picking' | 'off';
  current_aisle: string | null;
  last_lat: number | null; last_lng: number | null; last_seen: string | null;
  order_id: number | null; priority: string | null;
  current_step: number | null;
  step_aisle: string | null; step_shelf: number | null; step_location: string | null;
}

interface SlotProduct { name: string; code: string; client_name: string; }

@Component({
  selector: 'app-almacen',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './almacen.component.html',
  styleUrl: './almacen.component.scss',
})
export class AlmacenComponent implements OnInit, OnDestroy, AfterViewInit {
  @ViewChild('warehouseCanvas') canvasRef!: ElementRef<HTMLCanvasElement>;

  operators: OperatorLocation[] = [];
  hoveredOp: OperatorLocation | null = null;
  hoveredSlot: { aisle: string; shelf: number; products: SlotProduct[] } | null = null;
  tooltipX = 0; tooltipY = 0;
  lastUpdate = '';
  loading = true;
  error: string | null = null;

  // Layers
  showRacks    = true;
  showOps      = true;
  showHeatmap  = false;
  showProducts = true;

  // Productos cargados (aisle+shelf → productos)
  private productMap = new Map<string, SlotProduct[]>();

  private ctx!: CanvasRenderingContext2D;
  private sub?: Subscription;

  constructor(private api: ApiService, private zone: NgZone) {}

  ngOnInit(): void {
    this.loadProducts();
    this.loadOperators();
    this.sub = interval(10_000)
      .pipe(switchMap(() => this.api.getOperatorLocations()))
      .subscribe({ next: (r) => this.processOperators(r.operators) });
  }

  ngAfterViewInit(): void {
    const canvas = this.canvasRef.nativeElement;
    canvas.width  = RACKS_TOTAL_W;
    canvas.height = CANVAS_H;
    this.ctx = canvas.getContext('2d')!;
    this.draw();
  }

  ngOnDestroy(): void { this.sub?.unsubscribe(); }

  // ── Datos ─────────────────────────────────────────────────
  loadProducts(): void {
    this.api.getProducts('', 1, 200).subscribe({
      next: (r) => {
        this.productMap.clear();
        r.products.forEach((p: any) => {
          const key = `${p.aisle}-${p.shelf}`;
          if (!this.productMap.has(key)) this.productMap.set(key, []);
          this.productMap.get(key)!.push({ name: p.name, code: p.code, client_name: p.client_name });
        });
        this.zone.runOutsideAngular(() => this.draw());
      },
    });
  }

  loadOperators(): void {
    this.loading = true;
    this.api.getOperatorLocations().subscribe({
      next: (r) => { this.processOperators(r.operators); this.loading = false; },
      error: () => { this.error = 'No se pudo cargar las ubicaciones.'; this.loading = false; },
    });
  }

  processOperators(raw: any[]): void {
    this.operators = raw.map(op => ({ ...op } as OperatorLocation));
    this.lastUpdate = new Date().toLocaleTimeString();
    this.error = null;
    this.zone.runOutsideAngular(() => this.draw());
  }

  // ── DIBUJO ────────────────────────────────────────────────
  draw(): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);

    // Fondo
    ctx.fillStyle = '#0a0a14';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

    const gridY = TOP_M + HEADER_H; // Y donde empieza la cuadrícula de estantes

    // 1. Números de estantes (izquierda)
    this.drawShelfNumbers(ctx, gridY);

    // 2. Encabezados de pasillos
    this.drawAisleHeaders(ctx, gridY);

    // 3. Slots de estantes (la cuadrícula principal)
    if (this.showRacks) this.drawShelves(ctx, gridY);

    // 4. Heatmap de congestión
    if (this.showHeatmap) this.drawHeatmap(ctx, gridY);

    // 5. Operarios sobre sus estantes
    if (this.showOps) this.drawOperators(ctx, gridY);

    // 6. Zona recepción (abajo) y despacho (arriba del grid o rótulo)
    this.drawZones(ctx, gridY);

    // 7. Separadores de corredores
    this.drawCorridorLabels(ctx, gridY);
  }

  private slotRect(aisle: string, shelf: number, gridY: number) {
    const x = AISLE_X[aisle] ?? 0;
    const y = gridY + (shelf - 1) * SHELF_H;
    return { x, y, w: RACK_W, h: SHELF_H };
  }

  private drawShelfNumbers(ctx: CanvasRenderingContext2D, gridY: number): void {
    ctx.fillStyle = 'rgba(107,114,128,0.7)';
    ctx.font = '10px monospace';
    ctx.textAlign = 'right';
    for (let s = 1; s <= MAX_SH; s++) {
      const y = gridY + (s - 1) * SHELF_H + SHELF_H / 2 + 4;
      ctx.fillText(String(s), LEFT_M - 6, y);
    }
  }

  private drawAisleHeaders(ctx: CanvasRenderingContext2D, gridY: number): void {
    GROUPS.forEach(g => {
      // Calcular ancho del grupo
      const x0 = AISLE_X[g.aisles[0]];
      const x1 = AISLE_X[g.aisles[g.aisles.length - 1]] + RACK_W;
      const gw = x1 - x0;
      const cx = x0 + gw / 2;
      const cy = TOP_M + HEADER_H / 2;

      // Fondo del grupo
      ctx.fillStyle = 'rgba(30,35,50,0.8)';
      ctx.fillRect(x0, TOP_M, gw, HEADER_H - 4);
      ctx.strokeStyle = 'rgba(168,85,247,0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x0, TOP_M, gw, HEADER_H - 4);

      // Etiqueta del grupo (gris pequeño)
      ctx.fillStyle = 'rgba(107,114,128,0.8)';
      ctx.font = '9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(g.label, cx, cy - 6);

      // Letras de pasillo dentro del grupo
      g.aisles.forEach(a => {
        const ax = AISLE_X[a] + RACK_W / 2;
        ctx.fillStyle = '#c084fc';
        ctx.font = 'bold 14px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(a, ax, cy + 10);
      });
    });
  }

  private drawShelves(ctx: CanvasRenderingContext2D, gridY: number): void {
    const aisles = ['A', 'B', 'C', 'D', 'E', 'F'];

    aisles.forEach(aisle => {
      const maxS = AISLE_MAX[aisle] ?? MAX_SH;

      for (let shelf = 1; shelf <= MAX_SH; shelf++) {
        const { x, y, w, h } = this.slotRect(aisle, shelf, gridY);
        const hasProduct = this.productMap.has(`${aisle}-${shelf}`);
        const isPickingHere = this.operators.some(
          o => o.step_aisle === aisle && o.step_shelf === shelf && o.status === 'picking'
        );
        const outOfRange = shelf > maxS;

        // Fondo del slot
        if (isPickingHere) {
          ctx.fillStyle = 'rgba(251,191,36,0.18)';
        } else if (outOfRange) {
          ctx.fillStyle = 'rgba(255,255,255,0.01)';
        } else if (hasProduct && this.showProducts) {
          ctx.fillStyle = '#141824';
        } else {
          ctx.fillStyle = '#111420';
        }
        ctx.fillRect(x, y, w, h);

        // Borde
        if (isPickingHere) {
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 2;
        } else if (outOfRange) {
          ctx.strokeStyle = 'rgba(255,255,255,0.04)';
          ctx.lineWidth = 0.5;
        } else {
          ctx.strokeStyle = outOfRange ? 'rgba(194,65,12,0.15)' : 'rgba(194,65,12,0.45)';
          ctx.lineWidth = 0.8;
        }
        ctx.strokeRect(x, y, w, h);

        // Indicador de producto (punto pequeño)
        if (hasProduct && !outOfRange && this.showProducts) {
          ctx.fillStyle = isPickingHere ? '#fbbf24' : 'rgba(168,85,247,0.6)';
          ctx.beginPath();
          ctx.arc(x + w - 7, y + h / 2, 3, 0, Math.PI * 2);
          ctx.fill();
        }

        // Indicador de picking activo (barra izquierda)
        if (isPickingHere) {
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(x, y, 3, h);
        }

        // Número de estante encima del rango — tachado
        if (outOfRange) {
          ctx.strokeStyle = 'rgba(255,255,255,0.06)';
          ctx.lineWidth = 0.5;
          ctx.beginPath();
          ctx.moveTo(x + 4, y + h / 2);
          ctx.lineTo(x + w - 4, y + h / 2);
          ctx.stroke();
        }
      }

      // Borde exterior del pasillo completo
      const maxDrawn = Math.min(maxS, MAX_SH);
      ctx.strokeStyle = 'rgba(194,65,12,0.6)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(AISLE_X[aisle], gridY, RACK_W, maxDrawn * SHELF_H);
    });
  }

  private drawHeatmap(ctx: CanvasRenderingContext2D, gridY: number): void {
    const congestion: Record<string, number> = {};
    this.operators.filter(o => o.status === 'picking').forEach(o => {
      const a = o.step_aisle ?? o.current_aisle ?? '';
      if (a) congestion[a] = (congestion[a] ?? 0) + 1;
    });
    Object.entries(AISLE_X).forEach(([aisle, ax]) => {
      const count = congestion[aisle] ?? 0;
      if (count === 0) return;
      const alpha = Math.min(count * 0.18, 0.45);
      const maxS = Math.min(AISLE_MAX[aisle] ?? MAX_SH, MAX_SH);
      ctx.fillStyle = `rgba(239,68,68,${alpha})`;
      ctx.fillRect(ax, gridY, RACK_W, maxS * SHELF_H);
    });
  }

  private drawOperators(ctx: CanvasRenderingContext2D, gridY: number): void {
    this.operators.forEach(op => {
      const aisle = op.step_aisle ?? op.current_aisle;
      if (!aisle || !AISLE_X[aisle]) return;

      const shelf  = op.step_shelf ?? Math.ceil(MAX_SH / 2);
      const { x, y, w, h } = this.slotRect(aisle, shelf, gridY);
      const cx = x + w / 2;
      const cy = y + h / 2;
      const r  = 9;

      const color = op.status === 'picking'   ? '#fbbf24'
                  : op.status === 'available' ? '#4ade80' : '#6b7280';

      // Glow
      if (op.status !== 'off') {
        ctx.beginPath();
        ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
        ctx.fillStyle = op.status === 'picking' ? 'rgba(251,191,36,0.2)' : 'rgba(74,222,128,0.15)';
        ctx.fill();
      }

      // Círculo
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = '#0a0a14';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Iniciales
      const initials = op.name.split(' ').map((w: string) => w[0] ?? '').join('').slice(0, 2).toUpperCase();
      ctx.fillStyle = '#0a0a14';
      ctx.font = 'bold 8px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(initials, cx, cy + 3);
    });
  }

  private drawZones(ctx: CanvasRenderingContext2D, gridY: number): void {
    const totalW = RACKS_TOTAL_W;
    const zoneH  = 20;
    const gy2    = gridY + MAX_SH * SHELF_H;

    // Recepción abajo
    ctx.fillStyle = 'rgba(74,222,128,0.08)';
    ctx.fillRect(0, gy2 + 4, totalW, zoneH);
    ctx.strokeStyle = 'rgba(74,222,128,0.3)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0, gy2 + 4, totalW, zoneH);
    ctx.fillStyle = '#4ade80';
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('RECEPCIÓN / DESPACHO', totalW / 2, gy2 + 4 + zoneH / 2 + 3);
  }

  private drawCorridorLabels(ctx: CanvasRenderingContext2D, gridY: number): void {
    // Líneas verticales en los corredores
    const aisles = ['A', 'B', 'C', 'D', 'E', 'F'];
    // Corredores entre grupos: después de A, después de C, después de E
    const corridorAfter = ['A', 'C', 'E'];
    corridorAfter.forEach(a => {
      const cx = AISLE_X[a] + RACK_W + CORRIDOR / 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(cx, gridY);
      ctx.lineTo(cx, gridY + MAX_SH * SHELF_H);
      ctx.stroke();
      ctx.setLineDash([]);
      // Etiqueta pequeña
      ctx.fillStyle = 'rgba(107,114,128,0.5)';
      ctx.font = '8px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('↕', cx, gridY + MAX_SH * SHELF_H / 2);
    });
  }

  // ── Interactividad ────────────────────────────────────────
  onMouseMove(e: MouseEvent): void {
    const canvas = this.canvasRef.nativeElement;
    const rect   = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const gridY = TOP_M + HEADER_H;

    // ¿Hover sobre un operario?
    const hitOp = this.operators.find(op => {
      const aisle = op.step_aisle ?? op.current_aisle;
      if (!aisle || !AISLE_X[aisle]) return false;
      const shelf = op.step_shelf ?? Math.ceil(MAX_SH / 2);
      const { x, y, w, h } = this.slotRect(aisle, shelf, gridY);
      const cx = x + w / 2; const cy = y + h / 2;
      return Math.sqrt((mx - cx) ** 2 + (my - cy) ** 2) < 12;
    });

    // ¿Hover sobre un slot de estante?
    let hitSlot: { aisle: string; shelf: number; products: SlotProduct[] } | null = null;
    if (!hitOp) {
      for (const [aisle, ax] of Object.entries(AISLE_X)) {
        if (mx >= ax && mx <= ax + RACK_W) {
          const shelf = Math.floor((my - gridY) / SHELF_H) + 1;
          if (shelf >= 1 && shelf <= MAX_SH) {
            const products = this.productMap.get(`${aisle}-${shelf}`) ?? [];
            hitSlot = { aisle, shelf, products };
          }
          break;
        }
      }
    }

    this.zone.run(() => {
      this.hoveredOp   = hitOp ?? null;
      this.hoveredSlot = (!hitOp && hitSlot?.products.length) ? hitSlot : null;
      const show = hitOp || (hitSlot?.products.length);
      if (show) { this.tooltipX = e.clientX + 14; this.tooltipY = e.clientY - 10; }
    });
  }

  onMouseLeave(): void {
    this.zone.run(() => { this.hoveredOp = null; this.hoveredSlot = null; });
  }

  // ── Helpers ───────────────────────────────────────────────
  toggle(layer: 'racks'|'ops'|'heatmap'|'products'): void {
    if (layer === 'racks')    this.showRacks    = !this.showRacks;
    if (layer === 'ops')      this.showOps      = !this.showOps;
    if (layer === 'heatmap')  this.showHeatmap  = !this.showHeatmap;
    if (layer === 'products') this.showProducts = !this.showProducts;
    this.draw();
  }

  get pickingCount(): number   { return this.operators.filter(o => o.status === 'picking').length; }
  get availableCount(): number { return this.operators.filter(o => o.status === 'available').length; }

  statusLabel(s: string)  { return ({available:'Disponible', picking:'En picking', off:'Inactivo'})[s] ?? s; }
  priorityLabel(p: string){ return ({alta:'ALTA', media:'MEDIA', baja:'BAJA'})[p] ?? p; }
  timeSince(ts: string | null): string {
    if (!ts) return '—';
    const diff = Math.round((Date.now() - new Date(ts).getTime()) / 1000);
    if (diff < 60)   return `${diff}s`;
    if (diff < 3600) return `${Math.round(diff/60)}m`;
    return `${Math.round(diff/3600)}h`;
  }
}
