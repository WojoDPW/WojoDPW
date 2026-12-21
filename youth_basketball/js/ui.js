// Small helpers for building the page. Text always goes in as text, never as
// HTML, so a name can't inject markup.

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'style') Object.entries(value).forEach(([k, v]) => el.style.setProperty(k, v));
    else if (key === 'value') el.value = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

let toastTimer;
export function toast(message) {
  const el = document.getElementById('toast');
  // A dialog covers the page, so the message has to sit inside it to be seen.
  (document.querySelector('dialog[open]') || document.body).append(el);
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 4500);
}

export const field = (label, control, hint) =>
  h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), control,
    hint && h('span', { class: 'hint' }, hint));

// A row of tappable choices: checkboxes, or radio buttons with `single`.
export function choices(legend, name, options, selected, { single = false } = {}) {
  return h('fieldset', { class: 'field' },
    h('legend', { class: 'field-label' }, legend),
    h('div', { class: 'choices' }, options.map(({ value, label, color, title }) =>
      h('label', { class: color ? 'choice swatch' : 'choice', title, style: color && { '--swatch': color } },
        h('input', {
          type: single ? 'radio' : 'checkbox', name, value, checked: selected.includes(value),
          'aria-label': color ? label : undefined,
        }),
        h('span', {}, color ? '' : label)))));
}

export const checked = (form, name) =>
  [...form.querySelectorAll(`input[name="${name}"]:checked`)].map((i) => i.value);

// Opens a form in a dialog. onSubmit returns an error message to keep it open.
export function openForm({ title, body, submitLabel, onSubmit, extraSubmit, danger }) {
  const error = h('p', { class: 'form-error', role: 'alert' });
  const close = () => dialog.close();

  // Destructive actions ask for a second tap on the same button.
  const dangerButton = danger && h('button', {
    type: 'button', class: 'btn danger',
    onclick(e) {
      if (e.target.dataset.armed) {
        danger.run();
        close();
      } else {
        e.target.dataset.armed = 'yes';
        e.target.textContent = danger.confirm;
      }
    },
  }, danger.label);

  const form = h('form', {
    novalidate: true,
    onsubmit(e) {
      e.preventDefault();
      error.textContent = '';
      const again = e.submitter?.value === 'again';
      const problem = onSubmit(form, again);
      if (problem) error.textContent = problem;
      else if (!again) close();
    },
  },
  h('div', { class: 'dialog-head' },
    h('h2', {}, title),
    h('button', { type: 'button', class: 'btn quiet', onclick: close }, 'Cancel')),
  h('div', { class: 'dialog-body' }, body, error),
  h('div', { class: 'dialog-foot' },
    dangerButton,
    h('span', { class: 'spacer' }),
    extraSubmit && h('button', { class: 'btn', value: 'again' }, extraSubmit),
    h('button', { class: 'btn primary' }, submitLabel)));

  // Enter should save, not trigger whichever button comes first.
  form.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('input')) {
      e.preventDefault();
      form.requestSubmit(form.querySelector('.btn.primary'));
    }
  });

  const dialog = h('dialog', {
    onclose() {
      document.body.append(document.getElementById('toast'));
      dialog.remove();
    },
  }, form);
  document.body.append(dialog);
  dialog.showModal();
  return form;
}
