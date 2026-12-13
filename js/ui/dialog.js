// dialog.js — the one modal dialog shared by every page (<dialog id="dialog">).

export class Dialog {
  constructor(element) {
    this.el = element;
    this.titleEl = element.querySelector('[data-dialog-title]');
    this.bodyEl = element.querySelector('[data-dialog-body]');

    element.querySelector('[data-dialog-close]').addEventListener('click', () => this.close());
    // Clicking the backdrop (outside the dialog box) closes it.
    element.addEventListener('click', e => { if (e.target === element) this.close(); });
  }

  open(title, bodyHtml) {
    this.titleEl.textContent = title;
    this.bodyEl.innerHTML = bodyHtml;
    if (!this.el.open) this.el.showModal();
    this.bodyEl.querySelector('[autofocus]')?.focus();
  }

  close() {
    this.el.close();
  }

  /** Query inside the dialog body. */
  $(selector) {
    return this.bodyEl.querySelector(selector);
  }
}
