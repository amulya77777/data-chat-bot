import {
  ChangeDetectionStrategy,
  Component,
  computed,
  HostListener,
  input,
  signal,
} from '@angular/core';
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { CustomerRow, CustomerStatus } from '../models';
import { STATUSES } from '../mock-data';

type SortKey = keyof CustomerRow;

interface Column {
  key: SortKey;
  label: string;
  numeric?: boolean;
}

const AVATAR_COLORS = ['#e8e1ff', '#dff3e8', '#ffe8d6', '#dcecff', '#fde2ea', '#f1efd9'];

@Component({
  selector: 'app-data-table',
  imports: [CurrencyPipe, DatePipe, DecimalPipe],
  templateUrl: './data-table.html',
  styleUrl: './data-table.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DataTable {
  readonly rows = input.required<CustomerRow[]>();
  readonly title = input('Query results');

  protected readonly columns: Column[] = [
    { key: 'id', label: 'ID' },
    { key: 'name', label: 'Customer' },
    { key: 'company', label: 'Company' },
    { key: 'region', label: 'Region' },
    { key: 'plan', label: 'Plan' },
    { key: 'status', label: 'Status' },
    { key: 'orders', label: 'Orders', numeric: true },
    { key: 'revenue', label: 'Revenue', numeric: true },
    { key: 'lastOrder', label: 'Last order' },
  ];
  protected readonly pageSizes = [10, 25, 50, 100, 500];

  protected readonly search = signal('');
  protected readonly statusFilter = signal<CustomerStatus | 'All'>('All');
  protected readonly sortKey = signal<SortKey | null>(null);
  protected readonly sortDir = signal<1 | -1>(1);
  protected readonly pageSize = signal(25);
  protected readonly page = signal(1);
  protected readonly expanded = signal(false);
  protected readonly copied = signal(false);

  protected readonly statusOptions = computed(() => {
    const rows = this.rows();
    const counts = new Map<string, number>();
    for (const r of rows) counts.set(r.status, (counts.get(r.status) ?? 0) + 1);
    return [
      { value: 'All' as const, count: rows.length },
      ...STATUSES.filter((s) => counts.has(s)).map((s) => ({ value: s, count: counts.get(s)! })),
    ];
  });

  protected readonly filtered = computed(() => {
    const q = this.search().trim().toLowerCase();
    const status = this.statusFilter();
    return this.rows().filter(
      (r) =>
        (status === 'All' || r.status === status) &&
        (!q ||
          `${r.id} ${r.name} ${r.email} ${r.company} ${r.region} ${r.country} ${r.plan} ${r.status}`
            .toLowerCase()
            .includes(q)),
    );
  });

  protected readonly sorted = computed(() => {
    const key = this.sortKey();
    const rows = this.filtered();
    if (!key) return rows;
    const dir = this.sortDir();
    return [...rows].sort((a, b) => {
      const av = a[key];
      const bv = b[key];
      return (typeof av === 'number' && typeof bv === 'number' ? av - bv : String(av).localeCompare(String(bv))) * dir;
    });
  });

  protected readonly totalPages = computed(() => Math.max(1, Math.ceil(this.sorted().length / this.pageSize())));
  protected readonly startIndex = computed(() => (this.page() - 1) * this.pageSize());
  protected readonly pageRows = computed(() =>
    this.sorted().slice(this.startIndex(), this.startIndex() + this.pageSize()),
  );
  protected readonly rangeEnd = computed(() => Math.min(this.startIndex() + this.pageSize(), this.sorted().length));
  protected readonly filteredRevenue = computed(() => this.sorted().reduce((s, r) => s + r.revenue, 0));
  protected readonly filteredOrders = computed(() => this.sorted().reduce((s, r) => s + r.orders, 0));

  /** Up to 5 page buttons centred on the current page, with ellipses where pages are skipped. */
  protected readonly pageButtons = computed<(number | '…')[]>(() => {
    const total = this.totalPages();
    const cur = this.page();
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const start = Math.max(2, Math.min(cur - 1, total - 4));
    const end = Math.min(total - 1, Math.max(cur + 1, 5));
    const out: (number | '…')[] = [1];
    if (start > 2) out.push('…');
    for (let p = start; p <= end; p++) out.push(p);
    if (end < total - 1) out.push('…');
    out.push(total);
    return out;
  });

  protected onSearch(value: string): void {
    this.search.set(value);
    this.page.set(1);
  }

  protected setStatus(value: CustomerStatus | 'All'): void {
    this.statusFilter.set(value);
    this.page.set(1);
  }

  protected setPageSize(value: string): void {
    this.pageSize.set(Number(value));
    this.page.set(1);
  }

  protected goTo(page: number): void {
    this.page.set(Math.min(Math.max(1, page), this.totalPages()));
  }

  protected sortBy(key: SortKey): void {
    if (this.sortKey() !== key) {
      this.sortKey.set(key);
      this.sortDir.set(this.isNumeric(key) ? -1 : 1);
    } else if (this.sortDir() === (this.isNumeric(key) ? -1 : 1)) {
      this.sortDir.update((d) => (d === 1 ? -1 : 1));
    } else {
      this.sortKey.set(null);
    }
    this.page.set(1);
  }

  protected ariaSort(key: SortKey): string {
    if (this.sortKey() !== key) return 'none';
    return this.sortDir() === 1 ? 'ascending' : 'descending';
  }

  protected toggleExpanded(): void {
    this.expanded.update((v) => !v);
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.expanded()) this.expanded.set(false);
  }

  protected initials(name: string): string {
    return name
      .split(' ')
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
  }

  protected avatarColor(id: string): string {
    return AVATAR_COLORS[Number(id.slice(-2)) % AVATAR_COLORS.length];
  }

  protected exportCsv(): void {
    const header = ['ID', 'Customer', 'Email', 'Company', 'Region', 'Country', 'Plan', 'Status', 'Orders', 'Revenue', 'Last order'];
    const lines = this.sorted().map((r) => [
      r.id, r.name, r.email, r.company, r.region, r.country, r.plan, r.status, r.orders, r.revenue, r.lastOrder,
    ]);
    const csv = [header, ...lines]
      .map((line) => line.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `customers-${this.sorted().length}-rows.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  protected async copyAsTsv(): Promise<void> {
    const header = this.columns.map((c) => c.label).join('\t');
    const body = this.sorted()
      .map((r) => [r.id, r.name, r.company, r.region, r.plan, r.status, r.orders, r.revenue, r.lastOrder].join('\t'))
      .join('\n');
    try {
      await navigator.clipboard.writeText(`${header}\n${body}`);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 1600);
    } catch {
      /* clipboard unavailable (e.g. insecure context) */
    }
  }

  private isNumeric(key: SortKey): boolean {
    return this.columns.find((c) => c.key === key)?.numeric ?? false;
  }
}
