import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  signal,
  viewChild,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { DataTable } from './data-table/data-table';
import { createMockCustomers, runMockQuery } from './mock-data';
import { ChatMessage, Conversation } from './models';

let uid = 0;
const nextId = () => `${Date.now().toString(36)}-${(uid++).toString(36)}`;

@Component({
  selector: 'app-root',
  imports: [DataTable, DatePipe],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  /** The mock "database": 500 deterministic customer rows. */
  private readonly dataset = createMockCustomers(500);

  protected readonly suggestions = [
    { title: 'Show all 500 customers', hint: 'Full dataset with every column' },
    { title: 'Top 50 customers by revenue', hint: 'Sorted high → low, limited to 50' },
    { title: 'Active Enterprise customers in Europe', hint: 'Status + plan + region filters' },
    { title: 'Pending customers with revenue over $20k', hint: 'Status and a revenue threshold' },
  ];

  protected readonly conversations = signal<Conversation[]>([this.newConversation()]);
  protected readonly activeId = signal(this.conversations()[0].id);
  protected readonly active = computed(
    () => this.conversations().find((c) => c.id === this.activeId()) ?? this.conversations()[0],
  );
  protected readonly draft = signal('');
  /** Id of the conversation waiting for a reply, if any. */
  protected readonly pendingId = signal<string | null>(null);
  protected readonly sidebarOpen = signal(false);

  private readonly thread = viewChild<ElementRef<HTMLElement>>('thread');
  private readonly composer = viewChild<ElementRef<HTMLTextAreaElement>>('composer');

  protected readonly isPending = computed(() => this.pendingId() === this.activeId());
  protected readonly canSend = computed(() => !!this.draft().trim() && !this.pendingId());

  protected send(text = this.draft()): void {
    const prompt = text.trim();
    if (!prompt || this.pendingId()) return;

    const convoId = this.activeId();
    this.appendMessage(convoId, { id: nextId(), role: 'user', text: prompt, createdAt: new Date() });
    this.draft.set('');
    this.pendingId.set(convoId);
    this.scrollToBottom();

    // Simulate network + model latency.
    setTimeout(() => {
      const result = runMockQuery(prompt, this.dataset);
      this.appendMessage(convoId, {
        id: nextId(),
        role: 'assistant',
        text: result.text,
        rows: result.rows,
        filters: result.filters,
        stats: result.stats,
        createdAt: new Date(),
      });
      this.pendingId.set(null);
      this.scrollToLastMessage();
    }, 700 + Math.random() * 500);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      this.send();
    }
  }

  protected startNewChat(): void {
    const current = this.active();
    if (current.messages.length === 0) {
      this.sidebarOpen.set(false);
      this.focusComposer();
      return;
    }
    const convo = this.newConversation();
    this.conversations.update((list) => [convo, ...list]);
    this.activeId.set(convo.id);
    this.sidebarOpen.set(false);
    this.focusComposer();
  }

  protected openConversation(id: string): void {
    this.activeId.set(id);
    this.sidebarOpen.set(false);
    this.scrollToBottom('instant');
  }

  protected deleteConversation(id: string, event: Event): void {
    event.stopPropagation();
    const remaining = this.conversations().filter((c) => c.id !== id);
    const list = remaining.length ? remaining : [this.newConversation()];
    this.conversations.set(list);
    if (this.activeId() === id) this.activeId.set(list[0].id);
  }

  protected async copy(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      /* ignore */
    }
  }

  protected regenerate(message: ChatMessage): void {
    const msgs = this.active().messages;
    const idx = msgs.findIndex((m) => m.id === message.id);
    const prompt = msgs.slice(0, idx).reverse().find((m) => m.role === 'user')?.text;
    if (prompt) this.send(prompt);
  }

  protected queryCount(c: Conversation): number {
    return c.messages.filter((m) => m.role === 'user').length;
  }

  private appendMessage(convoId: string, message: ChatMessage): void {
    this.conversations.update((list) =>
      list.map((c) =>
        c.id !== convoId
          ? c
          : {
              ...c,
              title: c.messages.length === 0 ? this.titleFrom(message.text) : c.title,
              messages: [...c.messages, message],
            },
      ),
    );
  }

  private newConversation(): Conversation {
    return { id: nextId(), title: 'New chat', createdAt: new Date(), messages: [] };
  }

  private titleFrom(text: string): string {
    return text.length > 42 ? `${text.slice(0, 40).trimEnd()}…` : text;
  }

  private scrollToBottom(behavior: ScrollBehavior = 'smooth'): void {
    requestAnimationFrame(() => {
      const el = this.thread()?.nativeElement;
      el?.scrollTo({ top: el.scrollHeight, behavior });
    });
  }

  /** Bring the start of the newest reply into view so a large table doesn't push its intro off-screen. */
  private scrollToLastMessage(): void {
    requestAnimationFrame(() => {
      const el = this.thread()?.nativeElement;
      const last = el?.querySelector<HTMLElement>('.msg:last-of-type');
      last?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  private focusComposer(): void {
    requestAnimationFrame(() => this.composer()?.nativeElement.focus());
  }
}
