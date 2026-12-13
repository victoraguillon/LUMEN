// LUMEN · Vista "Evangelio del día" — lecturas litúrgicas vía /api/evangelio.
// El endpoint genera las lecturas de la Misa del día con la librería
// Breviarium (textos del rito romano en español, empaquetados), así la
// primera lectura, el salmo, la segunda lectura (domingos), la aclamación
// y el evangelio vienen completos y correctos cada día.
// Arquitectura offline-first: el Service Worker hace network-first sobre el
// endpoint, así la vista siempre toma el evangelio fresco con conexión y sirve
// la última copia cacheada sin ella.
const EvangelioView = {
    _data: null,
    _loading: false,
    _selectedOptionId: null,
    // Fecha consultada (AAAA-MM-DD); null = hoy. La API ya acepta ?date=,
    // así cualquier fecha se resuelve igual que la del día en curso.
    _viewDate: null,

    // Deep link: /evangelio?date=AAAA-MM-DD muestra las lecturas de esa fecha
    // (lo usan, entre otros, los días de la Novena de Aguinaldos).
    route: function() {
        const q = (this._viewDate && this._viewDate !== this._todayKey())
            ? 'date=' + encodeURIComponent(this._viewDate)
            : null;
        return { parts: [], query: q };
    },

    _validDateKey: function(v) {
        const s = String(v || '');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
        const y = +s.slice(0, 4), m = +s.slice(5, 7), d = +s.slice(8, 10);
        if (y < 2020 || y > 2030) return null;
        const dt = new Date(y, m - 1, d);
        if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
        return s;
    },

    applyRoute: function(params, query) {
        let v = null;
        try { v = new URLSearchParams(query || '').get('date'); } catch (e) { v = null; }
        const key = this._validDateKey(v);
        const next = (key && key !== this._todayKey()) ? key : null;
        if (next !== this._viewDate) {
            this._viewDate = next;
            this._data = null;
            this._selectedOptionId = null;
        }
    },

    // Abre el Evangelio en una fecha concreta (p. ej. el día de hoy de la
    // Novena/Misas de Aguinaldo). Reutiliza el mismo render y la misma API.
    openDate: function(dateStr) {
        const key = this._validDateKey(dateStr);
        this._data = null;
        this._selectedOptionId = null;
        this._viewDate = (key && key !== this._todayKey()) ? key : null;
        if (typeof LumenRouter !== 'undefined' && LumenRouter.currentView === 'evangelio') {
            this.load(this._viewDate);
            if (LumenRouter._syncUrl) LumenRouter._syncUrl({});
        } else {
            LumenRouter.navigateTo('evangelio', true);
        }
    },

    render: function() {
        const todayKey = this._todayKey();
        const viewedKey = this._viewDate || todayKey;
        const isTodayView = viewedKey === todayKey;
        const viewedLabel = this._formatDate(viewedKey);
        return `
            <div class="view">
                <!-- EVANGELIO — HERO -->
                <article class="evangelio-hero reveal reveal-delay-1" aria-label="Evangelio del día">
                    <div class="v-eyebrow on-gradient">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path><path d="M9 7h7"></path><path d="M9 11h5"></path></svg>
                        Evangelio del día
                    </div>
                    <p class="evangelio-date-text" id="evangelio-date-text">${viewedLabel}</p>
                    <h1 class="evangelio-title" id="evangelio-title">${isTodayView ? 'Lecturas de hoy' : 'Lecturas del día'}</h1>
                    <p class="evangelio-sub">Palabra del día según el calendario litúrgico romano: lecturas, salmo, aclamación y evangelio.</p>
                    <div class="evangelio-fecha">
                        <label class="evangelio-fecha-label" for="evangelio-picker-input">Consultar otra fecha</label>
                        <div class="evangelio-fecha-controls">
                            <input type="date" id="evangelio-picker-input" class="evangelio-fecha-input" min="2020-01-01" max="2030-12-31" value="${viewedKey}" onchange="EvangelioView.selectDate(this.value)" aria-label="Elegir fecha para ver sus lecturas">
                            <button type="button" id="evangelio-today-btn" class="btn evangelio-fecha-btn" onclick="EvangelioView.goToday()"${isTodayView ? ' disabled' : ''} aria-label="Ver las lecturas de hoy">Hoy</button>
                        </div>
                    </div>
                    <div class="evangelio-hero-actions">
                        <button class="btn" onclick="EvangelioView.copy()" aria-label="Copiar evangelio del día">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="14" height="14" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                            Copiar
                        </button>
                        <button class="btn" onclick="EvangelioView.share()" aria-label="Compartir evangelio del día">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="14" height="14" aria-hidden="true"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line></svg>
                            Compartir
                        </button>
                    </div>
                </article>

                <!-- CONTENIDO ASÍNCRONO (skeleton / lecturas / error) -->
                <div id="evangelio-body" aria-live="polite">${this._skeleton()}</div>
            </div>
        `;
    },

    init: function() {
        LumenRouter.initScrollReveal();
        if (this._data && (!this._viewDate || this._data.date === this._viewDate)) {
            this._renderData(this._data);
        } else if (!this._loading) {
            this.load(this._viewDate || undefined);
        }
    },

    _apiUrl: function(dateStr) {
        var loc = window.location;
        var base = /\.vercel\.app$/i.test(loc.hostname)
            ? '/api/evangelio'
            : 'https://lumenve.vercel.app/api/evangelio';
        // Solo se manda ?date= cuando la fecha consultada no es hoy; pedir
        // "hoy" sin parámetro mantiene la URL clásica (y su copia en caché).
        if (dateStr && dateStr !== this._todayKey()) return base + '?date=' + encodeURIComponent(dateStr);
        return base;
    },

    // load() reintenta la fecha actual; load('AAAA-MM-DD') salta a esa fecha
    // y load(null) vuelve a hoy.
    load: async function(dateStr) {
        if (this._loading) return;
        if (dateStr !== undefined) {
            this._viewDate = dateStr || null;
            this._selectedOptionId = null;
        }
        this._loading = true;
        const body = document.getElementById('evangelio-body');
        if (body) body.innerHTML = this._skeleton();
        this._syncHero();
        try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 12000);
            const res = await fetch(this._apiUrl(this._viewDate), { signal: controller.signal });
            clearTimeout(timer);
            if (!res.ok) throw new Error('API no disponible (' + res.status + ')');
            const data = await res.json();
            if (!data || typeof data !== 'object' || (!data.readings || !data.readings.length)) {
                throw new Error('Respuesta vacía de la API');
            }
            this._data = data;
            if (this._viewMounted()) this._renderData(data);
        } catch (e) {
            console.error('[evangelio]', e);
            const body = document.getElementById('evangelio-body');
            if (body) body.innerHTML = this._errorHTML();
        } finally {
            this._loading = false;
        }
    },

    retry: function() {
        this.load();
    },

    // Elige una fecha en el selector: valida el rango, descarta lo cargado
    // (era de otro día) y pide las lecturas de esa fecha. El selector de
    // celebración y la persistencia por fecha funcionan igual que hoy.
    selectDate: function(value) {
        const v = String(value || '');
        const input = document.getElementById('evangelio-picker-input');
        const resetInput = () => { if (input) input.value = this._viewedKey(this._data); };
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) { resetInput(); return; }
        const y = +v.slice(0, 4);
        if (y < 2020 || y > 2030) {
            resetInput();
            if (typeof LumenUI !== 'undefined' && LumenUI && LumenUI.showToast) {
                LumenUI.showToast('Fecha fuera del rango disponible (2020–2030)', 'error');
            }
            return;
        }
        this._data = null;
        this.load(v);
        if (typeof LumenRouter !== 'undefined' && LumenRouter._syncUrl) LumenRouter._syncUrl({});
    },

    goToday: function() {
        this._data = null;
        this.load(null);
        if (typeof LumenRouter !== 'undefined' && LumenRouter._syncUrl) LumenRouter._syncUrl({});
    },

    _todayKey: function() {
        const d = new Date();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        return d.getFullYear() + '-' + mm + '-' + dd;
    },

    _formatDate: function(key) {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key || '');
        if (!m) return '';
        const d = new Date(+m[1], +m[2] - 1, +m[3]);
        if (isNaN(d.getTime())) return '';
        return new Intl.DateTimeFormat('es-VE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
    },

    // Fecha que se está mostrando: la de los datos si vienen dados, si no la
    // elegida en el selector, si no hoy.
    _viewedKey: function(data) {
        return (data && data.date) || this._viewDate || this._todayKey();
    },

    _isTodayKey: function(key) {
        return key === this._todayKey();
    },

    // Refleja la fecha consultada en el hero (fecha, título, input y Hoy),
    // tanto al elegirla (durante la carga) como cuando llegan los datos.
    _syncHero: function(data) {
        const key = this._viewedKey(data);
        const isToday = this._isTodayKey(key);
        const dateEl = document.getElementById('evangelio-date-text');
        if (dateEl) dateEl.textContent = this._formatDate(key);
        const titleEl = document.getElementById('evangelio-title');
        if (titleEl) titleEl.textContent = isToday ? 'Lecturas de hoy' : 'Lecturas del día';
        const input = document.getElementById('evangelio-picker-input');
        if (input) input.value = key;
        const btn = document.getElementById('evangelio-today-btn');
        if (btn) btn.disabled = isToday;
    },

    _viewMounted: function() {
        return !!document.getElementById('evangelio-body');
    },

    _skeleton: function() {
        return `
            <div class="evangelio-skeleton" aria-hidden="true">
                <div class="sk-card"><div class="sk-line" style="width:45%;"></div><div class="sk-line" style="width:70%;"></div><div class="sk-line"></div></div>
                <div class="sk-card sk-card-gospel"><div class="sk-line" style="width:50%;"></div><div class="sk-line" style="width:75%;"></div><div class="sk-line" style="width:60%;"></div></div>
                <div class="sk-card"><div class="sk-line" style="width:40%;"></div><div class="sk-line"></div><div class="sk-line" style="width:65%;"></div></div>
            </div>
        `;
    },

    _errorHTML: function() {
        return `
            <div class="evangelio-error">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="40" height="40" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
                <h3>No pudimos cargar el Evangelio ${this._isTodayKey(this._viewedKey(this._data)) ? 'de hoy' : 'de la fecha elegida'}</h3>
                <p>Revisa tu conexión y vuelve a intentarlo.</p>
                <button class="btn btn-primary" onclick="EvangelioView.retry()">Reintentar</button>
            </div>
        `;
    },

    // Opciones de celebración del día (calendario común vs. festividad).
    // La API puede traer `options[]`; si no, se sintetiza una sola opción
    // con las lecturas clásicas (compatibilidad con respuestas anteriores).
    _options: function(data) {
        if (data && Array.isArray(data.options) && data.options.length) {
            return data.options.filter(o => o && o.lecturas && o.lecturas.length);
        }
        return [{ id: '__principal', titulo: (data && data.title) || 'Lecturas de hoy', relacion: 'calendario', lecturas: (data && data.readings) || [] }];
    },

    _selectedOption: function(data, options) {
        const opts = options || this._options(data);
        let stored = this._selectedOptionId;
        try {
            stored = window.localStorage.getItem('lumen-evangelio-opcion:' + (data.date || '')) || stored;
        } catch (e) { /* localStorage no disponible */ }
        const byStored = stored && opts.find(o => o.id === stored);
        if (byStored) return byStored;
        const byDefault = data.defaultOptionId && opts.find(o => o.id === data.defaultOptionId);
        return byDefault || opts[0];
    },

    selectOption: function(id) {
        this._selectedOptionId = id;
        try {
            window.localStorage.setItem('lumen-evangelio-opcion:' + (this._data && this._data.date ? this._data.date : ''), id);
        } catch (e) { /* sin persistencia */ }
        if (this._data && this._viewMounted()) this._renderData(this._data);
    },

    _renderData: function(data) {
        const body = document.getElementById('evangelio-body');
        if (!body) return;
        const options = this._options(data);
        const selected = this._selectedOption(data, options);

        let medCard = '';
        if (data.reflection && data.reflection.text) {
            medCard = `
                <section class="evangelio-meditacion reveal reveal-delay-3" aria-label="Meditación del día">
                    <h3>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
                        Meditación
                    </h3>
                    <div class="evangelio-med-text">${this._paragraphs(data.reflection.text)}</div>
                    ${data.reflection.cite ? `<cite class="evangelio-med-cite">${this._escape(data.reflection.cite)}</cite>` : ''}
                </section>
            `;
        }

        // Orden litúrgico estable: Primera lectura → Salmo → Segunda/Tercera
        // lectura → Aclamación → Evangelio (que va destacado al final).
        // Así se vea bien venga en ese orden (Breviarium) o en cualquier otro.
        const orderOf = (r) => {
            const lbl = String(r.label || '').toLowerCase();
            if (r.type === 'gospel') return 4;
            if (lbl.indexOf('primera') === 0) return 0;
            if (r.type === 'salmo') return 1;
            if (r.type === 'aleluya') return 3;
            if (r.type === 'lectura') return 2;
            return 5;
        };
        const sorted = (selected.lecturas || []).slice().sort((a, b) => orderOf(a) - orderOf(b));
        const gospel = sorted.find(r => r.type === 'gospel');
        const others = sorted.filter(r => r.type !== 'gospel');

        let lectIdx = 0;
        const othersHtml = others.map((r, i) => {
            const label = this._cardLabel(r, r.type === 'lectura' ? ++lectIdx : 0);
            return `
            <section class="evangelio-card reveal reveal-delay-${i === 0 ? 2 : 3}" aria-label="${this._escape(label)}">
                <h3 class="evangelio-card-title">${label}</h3>
                ${r.ref ? `<p class="evangelio-card-ref">${this._escape(r.ref)}</p>` : ''}
                <div class="evangelio-card-text">${this._paragraphs(r.text)}</div>
            </section>
        `;
        }).join('');

        const gospelHtml = gospel ? `
            <section class="evangelio-card evangelio-card-gospel reveal reveal-delay-4" aria-label="Evangelio">
                <h3 class="evangelio-card-title">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>
                    Evangelio
                </h3>
                ${gospel.ref ? `<p class="evangelio-card-ref">${this._escape(gospel.ref)}</p>` : ''}
                <div class="evangelio-card-text">${this._paragraphs(gospel.text)}</div>
            </section>
        ` : '';

        const sourceHtml = data.source ? `
            <p class="evangelio-source">
                Fuente: <a href="${LumenUI.sanitizeUrl(data.source) || '#'}" target="_blank" rel="noopener noreferrer">Vatican News · Evangelio de hoy</a>
            </p>
        ` : '';

        // Selector calendario común / festividad: solo si hay más de una
        // celebración elegible hoy. La elección se recuerda por fecha.
        let selectorHtml = '';
        if (options.length > 1) {
            const buttons = options.map((o) => {
                const active = o.id === selected.id;
                const tag = o.relacion === 'festividad' ? 'Festividad' : 'Calendario';
                return `<button type="button" class="evangelio-opcion-btn${active ? ' is-active' : ''}" aria-pressed="${active}" onclick="EvangelioView.selectOption('${String(o.id).replace(/[^a-z0-9_]/gi, '')}')">
                    <span class="evangelio-opcion-tag">${tag}</span>
                    <span class="evangelio-opcion-title">${this._escape(o.titulo || tag)}</span>
                </button>`;
            }).join('');
            selectorHtml = `<div class="evangelio-opciones reveal reveal-delay-1" role="group" aria-label="Celebración de hoy: elige las lecturas">${buttons}</div>`;
        }

        const conmem = (data.commemoraciones || []).filter(c => c && c.titulo);
        const conmemHtml = conmem.length ? `
            <p class="evangelio-conmemoracion reveal reveal-delay-3">
                ${conmem.length === 1 ? 'Hoy se conmemora también a' : 'Hoy se conmemoran también a'}: ${conmem.map(c => this._escape(c.titulo)).join(', ')}.
            </p>
        ` : '';

        body.innerHTML = selectorHtml + othersHtml + gospelHtml + conmemHtml + medCard + sourceHtml;
        this._syncHero(data);
        LumenRouter.initScrollReveal();
    },

    _cardLabel: function(r, lectIdx) {
        if (r.type === 'gospel') return 'Evangelio';
        if (r.type === 'salmo') return r.label || 'Salmo';
        if (r.type === 'aleluya') return 'Aclamación';
        if (r.type === 'lectura') {
            if (r.label) return r.label;
            return lectIdx === 2 ? 'Segunda lectura' : lectIdx === 3 ? 'Tercera lectura' : (lectIdx > 0 ? 'Primera lectura' : 'Lectura');
        }
        if (r.label) return r.label;
        return 'Lectura';
    },

    _paragraphs: function(text) {
        const safe = this._escape(text || '');
        return safe
            .split(/\n{2,}/)
            .map(p => `<p>${p.replace(/\n/g, '<br>')}</p>`)
            .join('');
    },

    _escape: function(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },

    _shareText: function() {
        const d = this._data;
        if (!d || !d.readings || !d.readings.length) return '';
        const opts = this._options(d);
        const selected = this._selectedOption(d, opts);
        var lectIdx = 0;
        const lines = [];
        const viewedKey = this._viewedKey(d);
        if (!this._isTodayKey(viewedKey)) lines.push('Lecturas del ' + this._formatDate(viewedKey));
        if (opts.length > 1 && selected.titulo) lines.push(selected.titulo);
        lines.push(...selected.lecturas.map((r) => {
            const label = this._cardLabel(r, r.type === 'lectura' ? ++lectIdx : 0);
            const ref = r.ref ? ' (' + r.ref + ')' : '';
            return label + ref + '\n' + r.text;
        }));
        if (d.reflection && d.reflection.text) {
            lines.push('Meditación\n' + (d.reflection.cite ? d.reflection.cite + ' — ' : '') + d.reflection.text);
        }
        return lines.join('\n\n') + '\n\n(LUMEN · Evangelio del día)';
    },

    copy: function() {
        const text = this._shareText();
        if (!text) {
            LumenUI.showToast('Las lecturas aún se están cargando', 'error');
            return;
        }
        if (navigator.clipboard) {
            navigator.clipboard.writeText(text).then(() => {
                LumenUI.showToast('Evangelio copiado', 'success');
            });
        } else {
            LumenUI.showToast('No se pudo copiar', 'error');
        }
    },

    share: function() {
        const text = this._shareText();
        if (!text) {
            LumenUI.showToast('Las lecturas aún se están cargando', 'error');
            return;
        }
        if (navigator.share) {
            navigator.share({ title: 'Evangelio del día (LUMEN)', text }).catch(() => {});
        } else {
            this.copy();
        }
    }
};