/* Novenas — Fase 2: 9 días con check, avance y celebración */
const NovenasView = {
    _nov: null,

    route: function() {
        return { parts: this._nov ? [this._nov] : [], query: null };
    },
    applyRoute: function(params) {
        this._nov = (params[0] && NOVENAS_DATA.some(function(n) { return n.id === params[0]; })) ? params[0] : null;
    },

    _progKey: 'lumen-novenas-progress',
    _read: function() { try { return JSON.parse(localStorage.getItem(this._progKey)) || {}; } catch (e) { return {}; } },
    _save: function(p) { localStorage.setItem(this._progKey, JSON.stringify(p)); },
    _novPct: function(id) {
        const nov = NOVENAS_DATA.find(function(n) { return n.id === id; });
        if (!nov || !nov.days.length) return 0;
        const done = (this._read()[id] || []).length;
        return Math.round((done / nov.days.length) * 100);
    },

    open: function(id) { this._nov = id; LumenRouter.navigateTo('novenas', true); },
    back: function() { this._nov = null; LumenRouter.navigateTo('novenas', true); },

    toggleDay: function(novId, dayIdx) {
        const p = this._read();
        const arr = (p[novId] || []).slice();
        const i = arr.indexOf(dayIdx);
        if (i > -1) arr.splice(i, 1); else arr.push(dayIdx);
        arr.sort(function(a, b) { return a - b; });
        p[novId] = arr;
        this._save(p);
        const nov = NOVENAS_DATA.find(function(n) { return n.id === novId; });
        if (nov && arr.length === nov.days.length) {
            LumenUI.celebrate('¡Novena completada!', 'Has rezado los ' + nov.days.length + ' días de la ' + nov.title + '.');

            const btn = document.getElementById('novena-day-btn-' + dayIdx);
            if (btn) { btn.classList.add('done'); btn.querySelector('.novena-check').textContent = '✓'; }
            return;
        }
        this._refreshDay(novId, dayIdx);
    },

    _refreshDay: function(novId, dayIdx) {
        const arr = (this._read()[novId] || []);
        const btn = document.getElementById('novena-day-btn-' + dayIdx);
        if (btn) {
            const done = arr.indexOf(dayIdx) > -1;
            btn.classList.toggle('done', done);
            const c = btn.querySelector('.novena-check');
            if (c) c.textContent = done ? '✓' : dayIdx + 1;
        }
        const bar = document.getElementById('novena-bar');
        const pct = this._novPct(novId);
        if (bar) bar.style.width = pct + '%';
    },

    // Novenas con ventana de calendario (p. ej. la de Aguinaldos, 12–24 de
    // diciembre, con los nueve días del 16 al 24). El resto de novenas no
    // declara `seasonal` y conserva su comportamiento de siempre.
    // Hoy en hora de Venezuela (misma regla que el Evangelio): la ventana
    // 12–24 dic y el día de hoy no deben saltar de noche según el TZ del
    // dispositivo o del servidor.
    _veTodayParts: function() {
        try {
            const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()).split('-');
            return { year: +p[0], month: +p[1], day: +p[2] };
        } catch (e) {
            const n = new Date();
            return { year: n.getFullYear(), month: n.getMonth() + 1, day: n.getDate() };
        }
    },

    _seasonalInfo: function(nov) {
        if (!nov || !nov.seasonal) return null;
        const now = new Date();
        const ve = this._veTodayParts();
        const year = ve.year;
        const month = ve.month;
        const day = ve.day;
        const startDay = nov.seasonal.novenaStartDay || 16;
        const total = nov.seasonal.novenaDays || nov.days.length;
        const part = function(s, which) { const p = String(s).split('-'); return which === 'm' ? (+p[0]) : (+p[1]); };
        const winMonth = part(nov.seasonal.startMonthDay || '12-12', 'm');
        const winStart = part(nov.seasonal.startMonthDay || '12-12', 'd');
        const winEnd = part(nov.seasonal.endMonthDay || '12-24', 'd');
        const inWindow = month === winMonth && day >= winStart && day <= winEnd;
        let phase = 'upcoming', todayDayNum = 0, daysUntil = null;
        if (inWindow && day >= startDay && day < startDay + total) {
            phase = 'active';
            todayDayNum = day - startDay + 1;
        } else if (inWindow && day < startDay) {
            phase = 'prep';
            daysUntil = startDay - day;
        } else if (month === winMonth && day > winEnd) {
            phase = 'done';
        } else {
            const target = new Date(year, winMonth - 1, startDay);
            if (now > new Date(year, winMonth - 1, winEnd)) target.setFullYear(year + 1);
            daysUntil = Math.max(0, Math.ceil((target - new Date(year, month - 1, day)) / 86400000));
        }
        return {
            inWindow: inWindow,
            phase: phase,
            todayDayNum: todayDayNum,
            daysUntil: daysUntil,
            focusDay: phase === 'active' ? todayDayNum : 1,
            year: year
        };
    },

    _seasonalBannerHTML: function(nov, s) {
        if (!s) return '';
        let eyebrow = 'Misas de Aguinaldo · Del 16 al 24 de diciembre';
        let title = '', body = '', actions = '';
        const goBtn = `<button type="button" class="btn" onclick="NovenasView.goToDay(${s.focusDay})">${s.phase === 'active' ? 'Ir al día de hoy' : 'Empezar por el Día 1'}</button>`;
        if (s.phase === 'active') {
            const d = nov.days[s.todayDayNum - 1] || {};
            title = 'Hoy es el Día ' + s.todayDayNum + ' de ' + nov.days.length;
            body = 'En la Misa de Aguinaldo de hoy' + (d.dateLabel ? ' (' + d.dateLabel + ')' : '') + ' meditamos: <strong>' + (d.title || '') + '</strong>. Lee la consideración, reza las oraciones de salida junto a María y José, y comparte la imagen del día.';
            actions = goBtn + ((typeof LumenShare !== 'undefined' && LumenShare.buttonHTML)
                ? LumenShare.buttonHTML('LumenShare.aguinaldoDia(' + s.todayDayNum + ')', 'Compartir imagen de hoy')
                : '');
        } else if (s.phase === 'prep') {
            title = 'Faltan ' + s.daysUntil + (s.daysUntil === 1 ? ' día' : ' días') + ' para la primera Misa de Aguinaldo';
            body = 'El 16 de diciembre comienza la novena. Desde hoy puedes preparar el pesebre en familia, leer el Día 1 y disponer todo para recibir al Niño Jesús al amanecer.';
            actions = goBtn;
        } else if (s.phase === 'done') {
            title = 'La Novena de Aguinaldos concluyó el 24 de diciembre';
            body = 'Puedes seguir rezándola en familia durante la Navidad para contemplar, día a día, el camino de María y José a Belén.';
            actions = goBtn;
        } else {
            title = 'Camino a las Misas de Aguinaldo';
            body = 'Esta novena se reza del 16 al 24 de diciembre' + (s.daysUntil ? ', dentro de ' + s.daysUntil + (s.daysUntil === 1 ? ' día' : ' días') : '') + '. Puedes leerla desde ya para prepararte junto al pesebre.';
            actions = goBtn;
        }
        return `<section class="aguinaldo-banner reveal" aria-label="Novena de Aguinaldos">
            <span class="aguinaldo-eyebrow">${eyebrow}</span>
            <h3>${title}</h3>
            <p>${body}</p>
            <div class="aguinaldo-banner-actions">${actions}</div>
        </section>`;
    },

    goToDay: function(dayNum) {
        const wrap = document.getElementById('novena-day-wrap-' + dayNum);
        if (!wrap) return;
        const det = wrap.querySelector('details');
        if (det) det.open = true;
        wrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },

    render: function() {
        if (!this._nov) {
            const imgMap = {
                'virgen-desatanudos': 'assets/desatanudos.jpg',
                'san-jose': 'assets/sanjose.webp',
                'sagrado-corazon': 'assets/sagradocorazon.jpg',
                'espiritu-santo': 'assets/espiritusanto.jpg',
                'san-charbel': 'assets/sancharbel.jpg',
                'padre-pio': 'assets/padrepio.jpg',
                'san-miguel': 'assets/sanmiguelarcangel.jpg',
            };
            const list = NOVENAS_DATA.slice();
            const sIdx = list.findIndex(function(n) { return !!n.seasonal; });
            if (sIdx > 0) {
                const sInfo = this._seasonalInfo(list[sIdx]);
                if (sInfo && sInfo.inWindow) list.unshift(list.splice(sIdx, 1)[0]);
            }
            const cards = list.map(function(n) {
                const pct = this._novPct(n.id);
                const img = imgMap[n.id];
                const iconHtml = img
                    ? `<img src="${img}" alt="${n.title}" class="v-media">`
                    : LumenIcons.novenas;
                const sInfo = n.seasonal ? this._seasonalInfo(n) : null;
                const seasonMeta = (sInfo && sInfo.inWindow) ? ' · Misas de Aguinaldo' : '';
                return `<button class="formacion-card reveal" onclick="NovenasView.open('${n.id}')">
                    <span class="fc-icon">${iconHtml}</span>
                    <span class="fc-body">
                        <span class="fc-title">${n.title}</span>
                        <span class="fc-desc">${n.description}</span>
                        <span class="fc-progress"><i style="width:${pct}%"></i></span>
                        <span class="fc-meta">${n.days.length} días${seasonMeta}${pct ? ' · ' + pct + '%' : ''}</span>
                    </span>
                </button>`;
            }, this).join('');
            return `
            <div class="view">
                <div class="v-header reveal">
                    <span class="v-eyebrow">Nueve días de oración ${LumenUI.liturgicalBadgeHTML()}</span>
                    <h1 class="v-title">Novenas de <em>fe y espera</em></h1>
                    <p class="v-sub">Reza durante nueve días pidiendo la intercesión de la Virgen, los santos y las devociones. Marca cada día al completarlo.</p>
                    <div class="hero-actions v-jcc v-mt20" >${LumenUI.streakChipHTML()}</div>
                </div>
                <div class="v-section" style="padding-top:0;">
                    <div class="formacion-grid v-stagger">${cards}</div>
                </div>
            </div>`;
        }

        const nov = NOVENAS_DATA.find(function(n) { return n.id === this._nov; }, this);
        if (!nov) return this.render();
        const done = (this._read()[nov.id] || []);
        const pct = this._novPct(nov.id);

        const seasonal = nov.seasonal ? this._seasonalInfo(nov) : null;
        const dailyBlock = (nov.dailyPrayers || []).map(function(p) {
            return `<p class="novena-prayer-title">${p.title}</p><p class="novena-prayer">${String(p.text || '').replace(/\n/g, '<br>')}</p>`;
        }).join('');
        const days = nov.days.map(function(d, idx) {
            const on = done.indexOf(d.day) > -1;
            const prayers = (d.prayers || []).map(function(p) { return `<p class="novena-prayer">${String(p).replace(/\n/g, '<br>')}</p>`; }).join('');
            const isToday = !!(seasonal && seasonal.phase === 'active' && d.day === seasonal.todayDayNum);
            const isFocus = !!(seasonal && d.day === seasonal.focusDay);
            const dayOfMonth = (nov.seasonal && nov.seasonal.novenaStartDay) ? (nov.seasonal.novenaStartDay + d.day - 1) : null;
            const isoDate = (seasonal && dayOfMonth) ? (seasonal.year + '-12-' + String(dayOfMonth).padStart(2, '0')) : null;
            const sub = [d.dateLabel || '', isToday ? 'Hoy · Misa de Aguinaldo' : ''].filter(Boolean).join(' · ');
            let dayActions = '';
            if (seasonal) {
                const audioText = ((d.verse && d.verse.text) ? (d.verse.cite + ': ' + d.verse.text + '. ') : '') + String(d.meditation || '');
                const audioBtn = (typeof LumenAudio !== 'undefined' && LumenAudio.buttonHTML && LumenAudio.supported())
                    ? LumenAudio.buttonHTML(audioText, 'Escuchar la meditación')
                    : '';
                const shareBtn = (typeof LumenShare !== 'undefined' && LumenShare.buttonHTML)
                    ? LumenShare.buttonHTML('LumenShare.aguinaldoDia(' + d.day + ')', 'Compartir imagen del día')
                    : '';
                const readingsBtn = (isoDate && typeof EvangelioView !== 'undefined')
                    ? `<button type="button" class="btn" onclick="EvangelioView.openDate('${isoDate}')" aria-label="Ver las lecturas de la Misa del ${d.dateLabel || 'día ' + d.day}">Lecturas de la Misa</button>`
                    : '';
                dayActions = `<div class="aguinaldo-day-actions">${shareBtn}${audioBtn}${readingsBtn}</div>`;
            }
            return `<div class="novena-day reveal" id="novena-day-wrap-${d.day}">
                <button id="novena-day-btn-${d.day}" class="novena-day-btn${on ? ' done' : ''}" onclick="NovenasView.toggleDay('${nov.id}', ${d.day})" aria-pressed="${on}">
                    <span class="novena-check">${on ? '✓' : d.day}</span>
                    <span class="novena-day-main">
                        <span class="novena-day-title">${on ? 'Completado · ' + d.title : d.title}</span>
                        ${sub ? `<span class="aguinaldo-day-sub">${sub}</span>` : ''}
                    </span>
                </button>
                <details class="si-details"${isFocus ? ' open' : ''}>
                    <summary>Meditación del día</summary>
                    <div class="reading-surface novena-meditation">${String(d.meditation || '').replace(/\n/g, '<br>')}</div>
                    ${prayers ? `<div class="novena-prayers">${prayers}</div>` : ''}
                    ${dailyBlock ? `<div class="aguinaldo-daily"><h4>Para continuar la celebración</h4>${dailyBlock}</div>` : ''}
                    ${dayActions}
                </details>
            </div>`;
        }).join('');

        const common = (nov.commonPrayers || []).map(function(p) {
            return `<details class="si-details"><summary>${p.title}</summary><div class="reading-surface glos-def">${String(p.text || '').replace(/\n/g, '<br>')}</div></details>`;
        }).join('');

        const finals = (nov.finalPrayers || []).map(function(p) {
            return `<details class="si-details"><summary>${p.title}</summary><div class="reading-surface glos-def">${String(p.text || '').replace(/\n/g, '<br>')}</div></details>`;
        }).join('');

        return `
        <div class="view">
            <h1 class="sr-only">${nov.title}</h1>
            <header class="formacion-mhead reveal">
                <button class="btn btn-icon" onclick="NovenasView.back()" aria-label="Volver a novenas">←</button>
                <div class="fm-title"><span class="fm-mod">${LumenIcons.novenas}${nov.title}</span>
                    <span class="fm-progress"><i id="novena-bar" style="width:${pct}%"></i></span>
                </div>
                <div class="fm-actions">${this.favHeart('novenas', nov.id, nov.title, 'Novenas')}</div>
            </header>
            <section class="formacion-hero compact reveal">
                <p class="novena-intro">${nov.introduction}</p>
            </section>
            ${seasonal ? this._seasonalBannerHTML(nov, seasonal) : ''}
            ${common ? `<section class="novena-block reveal"><h3>${seasonal ? 'Preparación y oración para todos los días' : 'Oraciones iniciales'}</h3>${common}</section>` : ''}
            <section class="novena-block reveal">
                <h3>Los ${nov.days.length} días</h3>
                <div class="novena-days">${days}</div>
            </section>
            ${finals ? `<section class="novena-block reveal"><h3>Oraciones finales</h3>${finals}</section>` : ''}
            ${(nov.sources && nov.sources.length) ? `<p class="novena-sources">Fuentes: ${nov.sources.join(' · ')}</p>` : ''}
        </div>`;
    },

    favHeart: function(kind, id, title, sub) {
        const on = LumenUI.isFavorite(kind, id) ? ' on' : '';
        const t = LumenUI._escJson(title), s = LumenUI._escJson(sub);
        return `<button class="fav-btn${on}" onclick="LumenUI.toggleFavorite('${kind}','${id}',${t},${s});this.classList.toggle('on')" aria-label="Favorito">♥</button>`;
    },

    init: function() {
        LumenRouter.initScrollReveal();
        LumenUI.applyReaderPrefs();
    }
};