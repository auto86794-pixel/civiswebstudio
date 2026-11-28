const offerStatuses = { draft: 'Piszkozat', sent: 'Elküldve', accepted: 'Elfogadva', rejected: 'Elutasítva' };
const offerMoney = new Intl.NumberFormat('hu-HU', {
  style: 'currency', currency: 'HUF', maximumFractionDigits: 0
});
const offerTotal = items => items.reduce((total, item) => total + item.amount, 0);
const shortDate = value => value ? String(value).slice(0, 10) : '';

function selectField(form, label, name, options, value = '') {
  const select = el('select', '', el('label', label, form));
  select.name = name;
  for (const [key, text] of options) el('option', text, select).value = key;
  select.value = value;
  return select;
}

function submit07(form, label, save) {
  const submit = el('button', label, form);
  const status = el('p', '', form);
  status.setAttribute('role', 'status');
  form.onsubmit = async event => {
    event.preventDefault();
    submit.disabled = true;
    status.textContent = '';
    try {
      await save(Object.fromEntries(new FormData(form)));
    } catch (error) {
      status.textContent = error.message;
    } finally {
      submit.disabled = false;
    }
  };
  return status;
}

function offerForm(parent, data, offer = {}) {
  const form = el('form', '', parent);
  form.hidden = true;
  const id = offer.id || crypto.randomUUID();
  const number = field(form, 'Ajánlatszám', 'number', offer.number);
  number.required = true;
  number.maxLength = 80;
  const client = selectField(form, 'Ügyfél', 'client_id',
    [['', 'Válassz ügyfelet'], ...data.clients.map(row => [row.id, row.name])], offer.client_id);
  client.required = true;
  const project = selectField(form, 'Projekt', 'project_id', []);
  function updateProjects(value) {
    project.replaceChildren();
    el('option', 'Nincs hozzárendelve', project).value = '';
    for (const row of data.projects.filter(row => row.client_id === client.value)) {
      el('option', row.title, project).value = row.id;
    }
    project.value = value || '';
  }
  updateProjects(offer.project_id);
  client.onchange = () => updateProjects('');
  selectField(form, 'Státusz', 'status', Object.entries(offerStatuses), offer.status || 'draft');
  field(form, 'Teljesítési határidő', 'due_date', shortDate(offer.due_date), 'date');
  field(form, 'Ajánlat érvényessége', 'valid_until', shortDate(offer.valid_until), 'date');
  field(form, 'Fizetési feltételek', 'payment_terms', offer.payment_terms, 'textarea').maxLength = 5000;

  const list = el('div', '', form);
  const total = el('strong', '', form);
  const readItems = () => Array.from(list.children, row => ({
    name: row.querySelector('[name="line_name"]').value,
    amount: Number(row.querySelector('[name="line_amount"]').value)
  }));
  const updateTotal = () => { total.textContent = 'Vállalási összeg · ' + offerMoney.format(offerTotal(readItems())); };
  function addItem(item = {}) {
    const row = el('div', '', list);
    row.className = 'offer-line';
    const name = field(row, 'Tétel megnevezése', 'line_name', item.name);
    name.required = true;
    name.maxLength = 250;
    const amount = field(row, 'Ár (Ft)', 'line_amount', item.amount, 'number');
    Object.assign(amount, { required: true, min: 0, max: 999999999999, step: 1 });
    button(row, 'Tétel kivétele', () => {
      if (list.children.length === 1) {
        name.value = '';
        amount.value = '';
      } else {
        row.remove();
      }
      add.disabled = list.children.length >= 50;
      updateTotal();
    });
    amount.oninput = updateTotal;
    add.disabled = list.children.length >= 50;
    updateTotal();
  }
  const add = el('button', 'Új tétel', form);
  add.type = 'button';
  add.onclick = () => addItem();
  for (const item of offer.items || [{}]) addItem(item);
  submit07(form, 'Ajánlat mentése', async values => {
    await api({ ...values, action: 'offer-save', id, items: readItems() });
    await load();
  });
  return form;
}

function printOffer(offer, client, project) {
  const popup = window.open('', '_blank');
  if (!popup) {
    $('message').textContent = 'A PDF előnézetéhez engedélyezd a felugró ablakokat.';
    return;
  }
  popup.opener = null;
  const doc = popup.document;
  doc.documentElement.lang = 'hu';
  doc.title = 'Ajánlat ' + offer.number;
  const theme = doc.createElement('meta');
  theme.name = 'color-scheme';
  theme.content = 'only light';
  doc.head.append(theme);
  const style = doc.createElement('link');
  style.rel = 'stylesheet';
  style.href = new URL('/admin/offer-print.css?v=07a', location.origin).href;
  doc.head.append(style);
  const header = el('header', '', doc.body);
  el('p', 'Cívis Webstúdió', header);
  el('h1', 'Ajánlat', header);
  el('p', offer.number, header);
  const recipient = el('section', '', doc.body);
  el('h2', client?.name || 'Ügyfél', recipient);
  if (client?.company) el('p', client.company, recipient);
  if (project) el('p', 'Projekt · ' + project.title, recipient);
  if (offer.due_date) el('p', 'Teljesítési határidő · ' + shortDate(offer.due_date), recipient);
  if (offer.valid_until) el('p', 'Érvényes · ' + shortDate(offer.valid_until), recipient);
  const table = el('table', '', doc.body);
  const headings = el('tr', '', el('thead', '', table));
  el('th', 'Megnevezés', headings);
  el('th', 'Ár', headings);
  const rows = el('tbody', '', table);
  for (const item of offer.items) {
    const row = el('tr', '', rows);
    el('td', item.name, row);
    el('td', offerMoney.format(item.amount), row);
  }
  const summary = el('p', 'Vállalási összeg · ' + offerMoney.format(offerTotal(offer.items)), doc.body);
  summary.className = 'summary';
  if (offer.payment_terms) {
    el('h2', 'Fizetési feltételek', doc.body);
    el('p', offer.payment_terms, doc.body);
  }
  button(doc.body, 'Nyomtatás / Mentés PDF-ként', () => popup.print());
}

function renderOffers(data) {
  const root = $('offers');
  if (data.clients.length) {
    const form = offerForm(root, data);
    button(root, 'Új ajánlat', () => { form.hidden = !form.hidden; });
  } else {
    el('p', 'Ajánlat létrehozásához először rögzíts egy ügyfelet.', root);
  }
  if (!data.offers.length) el('p', 'Még nincs mentett ajánlat.', root);
  for (const offer of data.offers) {
    const client = data.clients.find(row => row.id === offer.client_id);
    const project = data.projects.find(row => row.id === offer.project_id);
    const card = el('article', '', root);
    el('h3', offer.number + ' · ' + (client?.name || 'Ügyfél'), card);
    el('p', [project?.title, offerStatuses[offer.status], offerMoney.format(offerTotal(offer.items))].filter(Boolean).join(' · '), card);
    const actions = el('div', '', card);
    actions.className = 'actions';
    const form = offerForm(card, data, offer);
    button(actions, 'Szerkesztés', () => { form.hidden = !form.hidden; });
    button(actions, 'PDF előnézet', () => printOffer(offer, client, project));
  }
}

function asBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(new Error('A fájl beolvasása sikertelen.'));
    reader.readAsDataURL(file);
  });
}

function renderDocuments(data) {
  const root = $('documents');
  if (!data.integrations.documents) el('p', 'A feltöltéshez csatlakoztasd a privát Vercel Blob tárhelyet.', root);
  else if (!data.projects.length) el('p', 'Feltöltéshez először hozz létre egy projektet.', root);
  else {
    const form = el('form', '', root);
    const project = selectField(form, 'Projekt', 'project_id',
      [['', 'Válassz projektet'], ...data.projects.map(row => [row.id, row.title])]);
    project.required = true;
    const file = field(form, 'Dokumentum (legfeljebb 3 MB)', 'file', '', 'file');
    file.required = true;
    submit07(form, 'Feltöltés', async values => {
      const picked = file.files[0];
      if (!picked?.size || picked.size > 3000000) throw Error('Válassz egy legfeljebb 3 MB-os, nem üres fájlt.');
      await api({ action: 'document-upload', project_id: values.project_id, filename: picked.name, data: await asBase64(picked) });
      await load();
    });
  }
  if (!data.documents.length) el('p', 'Még nincs feltöltött dokumentum.', root);
  for (const doc of data.documents) {
    const card = el('article', '', root);
    el('h3', doc.filename, card);
    el('p', [data.projects.find(p => p.id === doc.project_id)?.title, fmt(doc.created_at),
      Math.ceil(doc.byte_count / 1024) + ' KB'].filter(Boolean).join(' · '), card);
    el('a', 'Letöltés', card).href = '/api/admin?document=' + encodeURIComponent(doc.id);
  }
}

function renderNotifications(data) {
  const root = $('notifications');
  el('p', 'Címzett · infociviswebstudio@gmail.com', root);
  if (!data.integrations.notifications) {
    el('p', 'A küldéshez állítsd be a Brevo API-kulcsot és a hitelesített feladó e-mail-címét.', root);
    return;
  }
  el('p', 'Új webes érdeklődő mentésekor automatikus e-mail indul. Az alábbi űrlappal tesztelheted a küldést.', root);
  const form = el('form', '', root);
  const subject = field(form, 'Tárgy', 'subject');
  subject.required = true;
  subject.maxLength = 140;
  const message = field(form, 'Üzenet', 'message', '', 'textarea');
  message.required = true;
  message.maxLength = 3000;
  const status = submit07(form, 'Értesítés küldése', async values => {
    await api({ ...values, action: 'notification-send' });
    form.reset();
    status.textContent = 'A Brevo átvette az értesítést kézbesítésre.';
  });
}

function render07(data) {
  const sections = ['offers', 'documents', 'notifications', 'backup'];
  for (const id of sections) $(id).replaceChildren();
  if (data.migrationRequired) {
    for (const id of sections) el('p', 'A modul aktiválásához futtasd le a 07-es adatbázis-migrációt.', $(id));
    return;
  }
  renderOffers(data);
  renderDocuments(data);
  renderNotifications(data);
  const backup = $('backup');
  el('p', 'Az export az összes CRM-rekordot és a dokumentumok nyilvántartását tartalmazza. A dokumentumfájlok a Dokumentumok menüből tölthetők le.', backup);
  const actions = el('div', '', backup);
  actions.className = 'actions';
  for (const [label, format] of [['Excel letöltése', 'xlsx'], ['JSON letöltése', 'json']]) {
    el('a', label, actions).href = '/api/admin?export=' + format;
  }
}

load();
