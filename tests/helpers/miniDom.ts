// Minimal but real DOM shim for event-delegation regression tests.
//
// The Vitest suite runs without a DOM library in this repo (and the sandbox has no
// network), yet the Settings drawer's bugs only appear with *real* bubbling
// events and ancestor attributes. This shim parses the rendered markup into a
// tree, supports the selectors SettingsView uses, and dispatches events that
// bubble target -> ancestor -> host exactly like a browser.

export interface MiniEvent {
  type: string;
  target: MiniElement | null;
  currentTarget: MiniElement | null;
  bubbles: boolean;
  key?: string;
  defaultPrevented?: boolean;
  preventDefault?: () => void;
  stopPropagation?: () => void;
}

type Listener = (event: MiniEvent) => void;

const VOID_TAGS = new Set([
  "input",
  "br",
  "hr",
  "img",
  "meta",
  "link",
  "source",
  "area",
  "base",
  "col",
  "embed",
  "param",
  "track",
  "wbr",
]);

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&nbsp;": " ",
};

export function decodeEntities(value: string): string {
  return value.replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, (match) => ENTITIES[match] ?? match);
}

function camelToKebab(value: string): string {
  return value.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`);
}

function kebabToCamel(value: string): string {
  return value.replace(/-([a-z])/g, (_match, char: string) => char.toUpperCase());
}

export class MiniClassList {
  constructor(private readonly element: MiniElement) {}

  private names(): string[] {
    return (this.element.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
  }

  add(...names: string[]): void {
    const next = new Set(this.names());
    for (const name of names) next.add(name);
    this.element.setAttribute("class", [...next].join(" "));
  }

  remove(...names: string[]): void {
    const remove = new Set(names);
    const next = this.names().filter((name) => !remove.has(name));
    this.element.setAttribute("class", next.join(" "));
  }

  contains(name: string): boolean {
    return this.names().includes(name);
  }

  toggle(name: string, force?: boolean): boolean {
    const has = this.contains(name);
    const next = force === undefined ? !has : force;
    if (next) this.add(name);
    else this.remove(name);
    return next;
  }

  toString(): string {
    return this.names().join(" ");
  }
}

export class MiniElement {
  readonly tagName: string;
  readonly children: MiniElement[] = [];
  parent: MiniElement | null = null;
  readonly ownerDocument: MiniDocument;
  private readonly attrs = new Map<string, string>();
  private readonly listeners = new Map<string, Listener[]>();
  private text = "";
  readonly classList: MiniClassList;
  readonly dataset: Record<string, string>;

  constructor(tagName: string, ownerDocument: MiniDocument, attrs: Record<string, string> = {}) {
    this.tagName = tagName.toLowerCase();
    this.ownerDocument = ownerDocument;
    this.classList = new MiniClassList(this);
    for (const [name, value] of Object.entries(attrs)) this.attrs.set(name.toLowerCase(), value);
    this.dataset = new Proxy(
      {},
      {
        get: (_target, property: string) =>
          this.attrs.get(`data-${camelToKebab(property)}`),
        set: (_target, property: string, value: unknown) => {
          this.attrs.set(`data-${camelToKebab(property)}`, String(value));
          return true;
        },
        deleteProperty: (_target, property: string) => {
          this.attrs.delete(`data-${camelToKebab(property)}`);
          return true;
        },
        has: (_target, property: string) =>
          this.attrs.has(`data-${camelToKebab(property)}`),
        ownKeys: () =>
          [...this.attrs.keys()]
            .filter((name) => name.startsWith("data-"))
            .map((name) => kebabToCamel(name.slice(5))),
        getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
      },
    ) as Record<string, string>;
  }

  getAttribute(name: string): string | null {
    return this.attrs.get(name.toLowerCase()) ?? null;
  }

  setAttribute(name: string, value: unknown): void {
    this.attrs.set(name.toLowerCase(), String(value));
  }

  removeAttribute(name: string): void {
    this.attrs.delete(name.toLowerCase());
  }

  hasAttribute(name: string): boolean {
    return this.attrs.has(name.toLowerCase());
  }

  get disabled(): boolean {
    return this.hasAttribute("disabled");
  }

  set disabled(value: boolean) {
    if (value) this.setAttribute("disabled", "");
    else this.removeAttribute("disabled");
  }

  get value(): string {
    return this.getAttribute("value") ?? "";
  }

  set value(next: string) {
    this.setAttribute("value", next);
  }

  get hidden(): boolean {
    return this.hasAttribute("hidden");
  }

  set hidden(value: boolean) {
    if (value) this.setAttribute("hidden", "");
    else this.removeAttribute("hidden");
  }

  get textContent(): string {
    let out = this.text;
    for (const child of this.children) out += child.textContent;
    return out;
  }

  set textContent(value: string) {
    this.text = String(value);
    this.clearChildren();
  }

  get innerHTML(): string {
    return this.children.map((child) => child.outerHTML).join("");
  }

  set innerHTML(html: string) {
    this.clearChildren();
    this.text = "";
    for (const node of parseHtml(String(html), this.ownerDocument)) this.append(node);
  }

  get outerHTML(): string {
    const attrs = [...this.attrs.entries()]
      .map(([name, value]) => ` ${name}="${value}"`)
      .join("");
    if (VOID_TAGS.has(this.tagName)) return `<${this.tagName}${attrs}>`;
    return `<${this.tagName}${attrs}>${this.innerHTML}${this.text}</${this.tagName}>`;
  }

  appendText(text: string): void {
    this.text += text;
  }

  append(child: MiniElement): void {
    if (child.parent) child.parent.removeChild(child);
    child.parent = this;
    this.children.push(child);
  }

  removeChild(child: MiniElement): void {
    const index = this.children.indexOf(child);
    if (index >= 0) this.children.splice(index, 1);
    child.parent = null;
  }

  replaceChildren(...nodes: MiniElement[]): void {
    this.clearChildren();
    this.text = "";
    for (const node of nodes) this.append(node);
  }

  private clearChildren(): void {
    for (const child of this.children) child.parent = null;
    this.children.length = 0;
  }

  contains(node: MiniElement | null): boolean {
    let current: MiniElement | null = node;
    while (current) {
      if (current === this) return true;
      current = current.parent;
    }
    return false;
  }

  closest<T extends MiniElement = MiniElement>(selector: string): T | null {
    let current: MiniElement | null = this;
    while (current) {
      if (matchesSelector(current, selector)) return current as T;
      current = current.parent;
    }
    return null;
  }

  matches(selector: string): boolean {
    return matchesSelector(this, selector);
  }

  querySelector<T extends MiniElement = MiniElement>(selector: string): T | null {
    return (this.querySelectorAll<T>(selector)[0] as T | undefined) ?? null;
  }

  querySelectorAll<T extends MiniElement = MiniElement>(selector: string): T[] {
    const out: T[] = [];
    const visit = (node: MiniElement): void => {
      for (const child of node.children) {
        if (matchesSelector(child, selector)) out.push(child as T);
        visit(child);
      }
    };
    visit(this);
    return out;
  }

  addEventListener(type: string, listener: Listener): void {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }

  removeEventListener(type: string, listener: Listener): void {
    const list = this.listeners.get(type);
    if (!list) return;
    const index = list.indexOf(listener);
    if (index >= 0) list.splice(index, 1);
  }

  focus(): void {
    /* no-op; focus does not affect the delegated handlers under test */
  }

  /** Dispatch a bubbling event from this element through its ancestors. */
  dispatchEvent(event: MiniEvent): void {
    event.target = event.target ?? this;
    let current: MiniElement | null = this;
    const path: MiniElement[] = [];
    while (current) {
      path.push(current);
      current = current.parent;
    }
    for (const node of path) {
      event.currentTarget = node;
      const list = node.listeners.get(event.type);
      if (list) {
        for (const listener of [...list]) listener(event);
      }
      if (event.bubbles === false) break;
    }
    event.currentTarget = null;
  }

  click(): void {
    this.dispatchEvent(this.ownerDocument.createEvent("click", this));
  }

  /** Number of listeners bound for `type` (regression tests assert delegation is not duplicated). */
  listenerCount(type: string): number {
    return this.listeners.get(type)?.length ?? 0;
  }

  emit(type: string): void {
    this.dispatchEvent(this.ownerDocument.createEvent(type, this));
  }
}

export class MiniInputElement extends MiniElement {}

export class MiniDocument {
  readonly documentElement: MiniElement;
  readonly body: MiniElement;

  constructor() {
    this.documentElement = new MiniElement("html", this);
    this.body = new MiniElement("body", this);
    this.documentElement.append(this.body);
  }

  createEvent(type: string, target: MiniElement): MiniEvent {
    return {
      type,
      target,
      currentTarget: null,
      bubbles: true,
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
      stopPropagation() {
        /* bubbling is short-lived in these tests */
      },
    };
  }

  createElement(tagName: string): MiniElement {
    return tagName.toLowerCase() === "input"
      ? new MiniInputElement(tagName, this)
      : new MiniElement(tagName, this);
  }

  querySelector<T extends MiniElement = MiniElement>(selector: string): T | null {
    return this.documentElement.querySelector<T>(selector);
  }

  querySelectorAll<T extends MiniElement = MiniElement>(selector: string): T[] {
    return this.documentElement.querySelectorAll<T>(selector);
  }
}

interface SelectorPart {
  tag: string;
  attrs: Array<{ name: string; value: string | null }>;
}

function parseSelector(selector: string): SelectorPart {
  const trimmed = selector.trim();
  const tagMatch = trimmed.match(/^[a-zA-Z0-9-]+/);
  const tag = tagMatch ? tagMatch[0].toLowerCase() : "";
  const attrs: SelectorPart["attrs"] = [];
  const attrRe = /\[\s*([a-zA-Z0-9_:.-]+)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\s*\]/g;
  let match: RegExpExecArray | null;
  while ((match = attrRe.exec(trimmed)) !== null) {
    attrs.push({ name: match[1].toLowerCase(), value: match[2] ?? match[3] ?? match[4] ?? null });
  }
  return { tag, attrs };
}

function matchesSelector(element: MiniElement, selector: string): boolean {
  for (const part of selector.split(",")) {
    const { tag, attrs } = parseSelector(part);
    if (tag && element.tagName !== tag) continue;
    let ok = true;
    for (const attr of attrs) {
      const actual = element.getAttribute(attr.name);
      if (actual === null) {
        ok = false;
        break;
      }
      if (attr.value !== null && actual !== attr.value) {
        ok = false;
        break;
      }
    }
    if (ok) return true;
  }
  return false;
}

function parseAttributes(source: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match: RegExpExecArray | null;
  while ((match = attrRe.exec(source)) !== null) {
    attrs[match[1]] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? "");
  }
  return attrs;
}

/** Parse an HTML fragment into detached nodes (no implicit html/body). */
export function parseHtml(html: string, ownerDocument: MiniDocument): MiniElement[] {
  const roots: MiniElement[] = [];
  const stack: MiniElement[] = [];
  const tagRe = /<(\/?)([a-zA-Z0-9-]+)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  const pushText = (raw: string): void => {
    const text = decodeEntities(raw);
    if (!text) return;
    const top = stack[stack.length - 1];
    if (top) {
      top.appendText(text);
    } else {
      const textNode = new MiniElement("#text", ownerDocument);
      textNode.textContent = text;
      roots.push(textNode);
    }
  };

  while ((match = tagRe.exec(html)) !== null) {
    pushText(html.slice(lastIndex, match.index));
    lastIndex = tagRe.lastIndex;
    const [, closing, rawTag, rawAttrs, selfClosing] = match;
    const tag = rawTag.toLowerCase();
    if (closing) {
      for (let index = stack.length - 1; index >= 0; index -= 1) {
        if (stack[index].tagName === tag) {
          stack.length = index;
          break;
        }
      }
      continue;
    }
    const element =
      tag === "input"
        ? new MiniInputElement(tag, ownerDocument, parseAttributes(rawAttrs))
        : new MiniElement(tag, ownerDocument, parseAttributes(rawAttrs));
    if (stack.length > 0) stack[stack.length - 1].append(element);
    else roots.push(element);
    if (!selfClosing && !VOID_TAGS.has(tag)) stack.push(element);
  }
  pushText(html.slice(lastIndex));
  return roots;
}

/** Install the shim on `globalThis` (returns a restore function). */
export function installMiniDom(): { document: MiniDocument; restore: () => void } {
  const document = new MiniDocument();
  const globals = globalThis as unknown as Record<string, unknown>;
  const original = {
    HTMLElement: globals.HTMLElement,
    HTMLInputElement: globals.HTMLInputElement,
    Element: globals.Element,
    document: globals.document,
    window: globals.window,
  };
  globals.HTMLElement = MiniElement;
  globals.HTMLInputElement = MiniInputElement;
  globals.Element = MiniElement;
  globals.document = document;
  globals.window = { document, confirm: undefined };
  return {
    document,
    restore: () => {
      for (const [key, value] of Object.entries(original)) {
        if (value === undefined) delete globals[key];
        else globals[key] = value;
      }
    },
  };
}

/** Mount the app-root shape: `<div data-language="zh"><div id="host"></div></div>`. */
export function createAppRoot(
  document: MiniDocument,
  attrs: Record<string, string>,
): { root: MiniElement; host: MiniElement } {
  const root = new MiniElement("div", document, attrs);
  const host = new MiniElement("div", document, { id: "settings-host" });
  root.append(host);
  document.body.append(root);
  return { root, host };
}

/** Let queued async click handlers settle. */
export async function flush(turns = 6): Promise<void> {
  for (let index = 0; index < turns; index += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}
