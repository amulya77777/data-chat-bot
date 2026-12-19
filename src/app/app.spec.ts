import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { createMockCustomers, runMockQuery } from './mock-data';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [App] }).compileComponents();
  });

  it('renders the welcome screen with suggestions', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.welcome h2')?.textContent).toContain('Ask anything');
    expect(el.querySelectorAll('.suggestion').length).toBe(4);
  });
});

describe('mock data', () => {
  const data = createMockCustomers(500);

  it('creates 500 deterministic rows', () => {
    expect(data.length).toBe(500);
    expect(createMockCustomers(500)[42]).toEqual(data[42]);
  });

  it('returns all 500 rows for a generic prompt', () => {
    expect(runMockQuery('show me the customers', data).rows.length).toBe(500);
  });

  it('applies status, region, sort and limit', () => {
    const res = runMockQuery('top 20 active customers in europe by revenue', data);
    expect(res.rows.length).toBe(20);
    expect(res.rows.every((r) => r.status === 'Active' && r.region === 'Europe')).toBe(true);
    expect(res.rows[0].revenue).toBeGreaterThanOrEqual(res.rows[19].revenue);
  });
});
