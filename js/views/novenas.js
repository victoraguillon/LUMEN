/* Novenas — Fase 2: 9 días con check, avance y celebración */
const NovenasView = {
    _nov: null,
    // Modo paso a paso (como los planes litúrgicos) solo para la novena
    // estacional de Aguinaldos: posición del día visible, persistida por año.
    _aguinaldoPos: null,
    _aguinaldoStep: 0,
    _aguinaldoYear: null,
    _aguinaldoKey: 'lumen-aguinaldo-pos',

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

    open: function(id) {
        // Aguinaldos: cuenta regresiva hasta el 15 de diciembre; la novena
        // se habilita del 15 al 24 (en diciembre, hora de Caracas).
        if (id === 'novena-aguinaldos') {
            const ve = this._veTodayParts();
            if (ve.month === 12 && ve.day >= 1 && ve.day < 15) {
                const faltan = 15 - ve.day;
                LumenUI.showToast('La Novena de Aguinaldos se habilita el 15 de diciembre · faltan ' + faltan + (faltan === 1 ? ' día' : ' días'), 'error');
                return;
            }
        }
        this._nov = id; LumenRouter.navigateTo('novenas', true);
    },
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
            daysUntil = Math.max(0, 15 - day);
        } else if (month === winMonth && day > winEnd) {
            phase = 'done';
        } else {
            const target = new Date(year, winMonth - 1, 15);
            if (now > new Date(year, winMonth - 1, winEnd)) target.setFullYear(year + 1);
            daysUntil = Math.max(0, Math.ceil((target - new Date(year, month - 1, day)) / 86400000));
        }
        return {
            inWindow: inWindow,
            phase: phase,
            todayDayNum: todayDayNum,
            daysUntil: daysUntil,
            focusDay: phase === 'active' ? todayDayNum : 1,
            day: day,
            year: year
        };
    },

    _seasonalBannerHTML: function(nov, s) {
        if (!s) return '';
        let eyebrow = 'Misas de Aguinaldo';
        let title = '', body = '', actions = '';
        const shareBtn = function(n) {
            return (typeof LumenShare !== 'undefined' && LumenShare.buttonHTML)
                ? LumenShare.buttonHTML('LumenShare.aguinaldoDia(' + n + ')', 'Compartir imagen del día')
                : '';
        };
        if (s.phase === 'active') {
            const d = nov.days[s.todayDayNum - 1] || {};
            title = 'Hoy es el Día ' + s.todayDayNum + ' de ' + nov.days.length;
            body = 'En la Misa de Aguinaldo de hoy' + (d.dateLabel ? ' (' + d.dateLabel + ')' : '') + ' meditamos: <strong>' + (d.title || '') + '</strong>. Lee la consideración, reza las oraciones de salida junto a María y José, y comparte la imagen del día.';
            actions = `<button type="button" class="btn" onclick="NovenasView.goToDay(${s.focusDay}, true)">Ir al día de hoy</button>` + shareBtn(s.todayDayNum);
        } else if (s.phase === 'prep' && s.day < 15) {
            const faltan = Math.max(0, 15 - s.day);
            title = 'Cuenta regresiva para las Misas de Aguinaldo';
            body = 'Faltan <strong>' + faltan + (faltan === 1 ? ' día' : ' días') + '</strong> para que se habilite la Novena de Aguinaldos el 15 de diciembre. Prepara el pesebre en familia y espera, junto a María y José, la llegada del Niño Jesús.';
            actions = '';
        } else if (s.phase === 'prep') {
            title = '¡Hoy se habilita la Novena de Aguinaldos!';
            body = 'Camina día a día con María y José rumbo a Belén: oración, meditación y Gozos en un recorrido sencillo para rezar en familia al amanecer.';
            actions = `<button type="button" class="btn" onclick="NovenasView.goToDay(1, true)">Ir a la Novena</button>` + shareBtn(1);
        } else if (s.phase === 'done') {
            title = 'La Novena de Aguinaldos ya concluyó';
            body = 'Puedes seguir rezándola en familia durante la Navidad para contemplar, día a día, el camino de María y José a Belén.';
            actions = `<button type="button" class="btn" onclick="NovenasView.goToDay(1, true)">Leer la novena</button>`;
        } else {
            title = 'Camino a las Misas de Aguinaldo';
            body = 'La Novena de Aguinaldos se habilita el 15 de diciembre. Mientras tanto, prepara el pesebre en familia junto a María y José.';
            actions = '';
        }
        return `<section class="aguinaldo-banner reveal" aria-label="Novena de Aguinaldos">
            <span class="aguinaldo-eyebrow">${eyebrow}</span>
            <h3>${title}</h3>
            <p>${body}</p>
            <div class="aguinaldo-banner-actions">${actions}</div>
        </section>`;
    },

    // ---- Aguinaldos en modo plan: un día por pantalla, recorrido por pasos
    // dentro de cada día (como el Rosario): oración para todos los días →
    // Virgen → San José → meditación → Gozos → Niño Jesús. Al terminar los
    // Gozos el día queda marcado como rezado. ----
    _aguinaldoSteps: function(nov) {
        const findPrayer = function(arr, frag) {
            return (arr || []).find(function(p) { return String(p.title || '').toLowerCase().indexOf(frag) > -1; }) || null;
        };
        const diaria = findPrayer(nov.commonPrayers, 'todos los días');
        const virgen = findPrayer(nov.dailyPrayers, 'virgen');
        const jose = findPrayer(nov.dailyPrayers, 'san josé');
        const gozos = findPrayer(nov.dailyPrayers, 'gozos');
        const nino = findPrayer(nov.dailyPrayers, 'niño jesús');
        const steps = [];
        if (diaria) steps.push({ key: 'diaria', label: 'Oración para todos los días', title: diaria.title, text: diaria.text });
        if (virgen) steps.push({ key: 'virgen', label: 'A la Santísima Virgen', title: virgen.title, text: virgen.text });
        if (jose) steps.push({ key: 'jose', label: 'A San José', title: jose.title, text: jose.text });
        steps.push({ key: 'meditacion', label: 'Meditación del día' });
        if (gozos) steps.push({ key: 'gozos', label: 'Gozos', title: gozos.title, text: gozos.text });
        if (nino) steps.push({ key: 'nino', label: 'Al Niño Jesús', title: nino.title, text: nino.text });
        return steps;
    },
    _aguinaldoInit: function(nov, seasonal) {
        const total = nov.days.length;
        if (this._aguinaldoPos == null || this._aguinaldoYear !== seasonal.year) {
            let pos = 0, step = 0;
            try {
                const s = JSON.parse(localStorage.getItem(this._aguinaldoKey));
                if (s && s.year === seasonal.year && isFinite(s.pos)) {
                    pos = Math.max(0, Math.min(total, Math.floor(s.pos)));
                    // v2: nuevo orden (Virgen y San José antes de la meditación).
                    if (s.v === 2 && isFinite(s.step)) step = Math.max(0, Math.floor(s.step));
                }
            } catch (e) { /* sin posición guardada: Día 1 */ }
            this._aguinaldoPos = pos;
            this._aguinaldoStep = pos >= total ? 0 : Math.min(step, this._aguinaldoSteps(nov).length - 1);
            this._aguinaldoYear = seasonal.year;
        }
    },
    _aguinaldoSave: function() {
        try { localStorage.setItem(this._aguinaldoKey, JSON.stringify({ v: 2, year: this._aguinaldoYear, pos: this._aguinaldoPos, step: this._aguinaldoStep })); } catch (e) {}
    },
    _aguinaldoSetDone: function(nov, dayNum, on) {
        const p = this._read();
        const arr = (p[nov.id] || []).slice();
        const i = arr.indexOf(dayNum);
        if (on && i < 0) arr.push(dayNum);
        if (!on && i > -1) arr.splice(i, 1);
        arr.sort(function(a, b) { return a - b; });
        p[nov.id] = arr;
        this._save(p);
    },
    _aguinaldoDone: function(nov) {
        return this._read()[nov.id] || [];
    },
    // Un día se puede abrir si es el primero, si ya está completado, si el
    // anterior está completado (recién desbloqueado) o si es el día en
    // curso. Todo lo demás permanece bloqueado en el selector.
    _aguinaldoCanOpen: function(nov, dayNum) {
        if (dayNum <= 1) return true;
        const done = this._aguinaldoDone(nov);
        if (done.indexOf(dayNum) > -1 || done.indexOf(dayNum - 1) > -1) return true;
        const cur = (this._aguinaldoPos != null && this._aguinaldoPos < nov.days.length) ? nov.days[this._aguinaldoPos] : null;
        return !!cur && cur.day === dayNum;
    },
    _aguinaldoDayNavHTML: function(nov) {
        const done = this._aguinaldoDone(nov);
        const curDay = (this._aguinaldoPos != null && this._aguinaldoPos < nov.days.length) ? nov.days[this._aguinaldoPos].day : null;
        return nov.days.map((d) => {
            const isDone = done.indexOf(d.day) > -1;
            const isCurrent = curDay === d.day;
            const can = this._aguinaldoCanOpen(nov, d.day);
            const cls = ['aguinaldo-day-chip', isDone ? 'is-done' : '', isCurrent ? 'is-current' : '', can ? '' : 'is-locked'].filter(Boolean).join(' ');
            const label = isDone
                ? ('Día ' + d.day + ', completado')
                : (can ? ('Ir al Día ' + d.day) : ('Día ' + d.day + ' bloqueado: completa primero el Día ' + (d.day - 1)));
            const inner = isDone ? '✓' : (can ? String(d.day) : '🔒');
            return `<button type="button" class="${cls}"${can ? '' : ' aria-disabled="true"'} aria-label="${label}"${isCurrent ? ' aria-current="true"' : ''} title="${label}" onclick="NovenasView.goToDay(${d.day})">${inner}</button>`;
        }).join('');
    },
    _aguinaldoCurrent: function() {
        const nov = NOVENAS_DATA.find((n) => n.id === this._nov);
        if (!nov || !nov.seasonal) return null;
        const seasonal = this._seasonalInfo(nov);
        this._aguinaldoInit(nov, seasonal);
        return { nov: nov, seasonal: seasonal };
    },
    // Acciones fijas del día (fuera del contenido de cada paso, debajo de
    // «Siguiente»): compartir la imagen del día y ver las lecturas de su
    // Misa. Viven en un contenedor que no se reemplaza al cambiar de paso,
    // así persisten al quitar la reflexión. Sin audio ni marca manual: el
    // día se marca solo al terminar los Gozos.
    _aguinaldoPersistActionsHTML: function(nov, seasonal) {
        const pos = this._aguinaldoPos;
        if (pos == null || pos >= nov.days.length) return '';
        const d = nov.days[pos];
        const shareBtn = (typeof LumenShare !== 'undefined' && LumenShare.buttonHTML)
            ? LumenShare.buttonHTML('LumenShare.aguinaldoDia(' + d.day + ')', 'Compartir imagen del día') : '';
        const winMonth = (+String(nov.seasonal.startMonthDay || '12-12').split('-')[0]) || 12;
        const isoDate = seasonal.year + '-' + String(winMonth).padStart(2, '0') + '-' + String(nov.seasonal.novenaStartDay + d.day - 1).padStart(2, '0');
        const readingsBtn = (typeof EvangelioView !== 'undefined' && EvangelioView.openDate)
            ? `<button type="button" class="btn" onclick="EvangelioView.openDate('${isoDate}')" aria-label="Ver las lecturas de la Misa del ${d.dateLabel || 'día ' + d.day}">Lecturas de la Misa</button>` : '';
        return `${shareBtn}${readingsBtn}`;
    },
    _aguinaldoStepHTML: function(nov, seasonal) {
        const total = nov.days.length;
        const pos = this._aguinaldoPos;
        if (pos >= total) {
            return `<div class="plan-step-content">
                <div class="plan-step-meta"><span class="plan-day">Novena completada</span></div>
                <h2>¡Novena de Aguinaldos completada!</h2>
                <p>Has recorrido los nueve días junto a María y José camino de Belén, hasta la víspera del nacimiento. Puedes volver a empezar cuando quieras o seguir celebrando en familia durante la Navidad.</p>
                <div class="hero-actions v-jcc v-mt20">
                    <button class="btn btn-primary" onclick="NovenasView.aguinaldoRestart()">Volver a empezar</button>
                    <button class="btn btn-outline" onclick="NovenasView.back()">Ver otras novenas</button>
                </div>
            </div>`;
        }
        const steps = this._aguinaldoSteps(nov);
        const stepIdx = Math.min(Math.max(0, this._aguinaldoStep), steps.length - 1);
        const step = steps[stepIdx];
        const d = nov.days[pos];
        const isToday = !!(seasonal.phase === 'active' && d.day === seasonal.todayDayNum);
        let title, body;
        if (step.key === 'meditacion') {
            title = d.title;
            const verse = d.verse ? `<blockquote class="aguinaldo-verse"><p>&ldquo;${d.verse.text}&rdquo;</p><cite>${d.verse.cite}</cite></blockquote>` : '';
            const prayers = (d.prayers || []).map(function(p) { return `<p class="novena-prayer">${String(p).replace(/\n/g, '<br>')}</p>`; }).join('');
            body = `${verse}
                <div class="reading-surface novena-meditation">${String(d.meditation || '').replace(/\n/g, '<br>')}</div>
                ${prayers ? `<div class="novena-prayers">${prayers}</div>` : ''}`;
        } else {
            title = step.title || step.label;
            body = `<div class="reading-surface novena-meditation">${String(step.text || '').replace(/\n/g, '<br>')}</div>`;
        }
        const note = step.key === 'gozos'
            ? '<p class="plan-note">Al dar «Siguiente» al terminar los Gozos, el día quedará marcado como rezado y seguirás con la oración al Niño Jesús.</p>' : '';
        const allSteps = total * steps.length;
        const pct = Math.round(((pos * steps.length + stepIdx) / allSteps) * 100);
        return `<div class="plan-step-content">
            <div class="plan-step-meta">
                <span class="plan-day">Día ${d.day} de ${total}</span>
                ${d.dateLabel ? `<span class="plan-week">${d.dateLabel}</span>` : ''}
                <span class="plan-week">${step.label} · ${stepIdx + 1} / ${steps.length}</span>
                ${isToday ? '<span class="plan-week">Hoy · Misa de Aguinaldo</span>' : ''}
            </div>
            <h2>${title}</h2>
            ${body}
            ${note}
            <div class="rosario-progress"><i id="aguinaldo-bar" style="width:${pct}%"></i></div>
        </div>`;
    },
    _aguinaldoNextLabel: function(nov) {
        const steps = this._aguinaldoSteps(nov);
        if (this._aguinaldoStep < steps.length - 1) return 'Siguiente →';
        return this._aguinaldoPos >= nov.days.length - 1 ? 'Terminar la novena' : 'Siguiente día →';
    },
    _rerenderAguinaldo: function(nov, seasonal) {
        const box = document.getElementById('aguinaldo-step');
        if (!box || !nov) { LumenRouter.navigateTo('novenas', true); return; }
        if (typeof LumenAudio !== 'undefined' && LumenAudio.stop) LumenAudio.stop();
        const total = nov.days.length;
        const pos = this._aguinaldoPos;
        box.innerHTML = this._aguinaldoStepHTML(nov, seasonal);
        const dayNav = document.getElementById('aguinaldo-day-nav');
        if (dayNav) dayNav.innerHTML = this._aguinaldoDayNavHTML(nov);
        const counter = document.getElementById('aguinaldo-counter');
        if (counter) counter.textContent = 'Día ' + Math.min(pos + 1, total) + ' / ' + total;
        const nav = document.getElementById('aguinaldo-nav');
        if (nav) nav.style.display = pos >= total ? 'none' : '';
        const prev = document.getElementById('aguinaldo-prev-btn');
        if (prev) prev.disabled = pos <= 0 && this._aguinaldoStep <= 0;
        const next = document.getElementById('aguinaldo-next-btn');
        if (next) next.textContent = this._aguinaldoNextLabel(nov);
        // Barra fija de acciones debajo de «Siguiente»: se actualiza con el
        // día visible pero nunca se borra al cambiar de paso.
        const persist = document.getElementById('aguinaldo-persist-actions');
        if (persist) {
            persist.innerHTML = pos >= total ? '' : this._aguinaldoPersistActionsHTML(nov, seasonal);
            persist.style.display = pos >= total ? 'none' : '';
        }
        const bar = document.getElementById('novena-bar');
        if (bar) bar.style.width = this._novPct(nov.id) + '%';
        box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    aguinaldoNext: function() {
        const cur = this._aguinaldoCurrent();
        if (!cur) return;
        const nov = cur.nov, seasonal = cur.seasonal;
        const total = nov.days.length;
        const steps = this._aguinaldoSteps(nov);
        const step = steps[Math.min(this._aguinaldoStep, steps.length - 1)];
        // Al terminar los Gozos, el día queda marcado como rezado.
        if (step && step.key === 'gozos' && this._aguinaldoPos < total) {
            this._aguinaldoSetDone(nov, nov.days[this._aguinaldoPos].day, true);
        }
        let congrats = null;
        if (this._aguinaldoStep < steps.length - 1) {
            this._aguinaldoStep++;
        } else if (this._aguinaldoPos < total - 1) {
            // Cierre del día (Niño Jesús): por si se llegó sin pasar por los
            // Gozos, el día también queda rezado al avanzar. Al terminar el
            // día se muestra el aviso de felicitación y el siguiente queda
            // desbloqueado en el selector.
            const finishedDay = nov.days[this._aguinaldoPos].day;
            const nextDay = nov.days[this._aguinaldoPos + 1].day;
            this._aguinaldoSetDone(nov, finishedDay, true);
            this._aguinaldoPos++;
            this._aguinaldoStep = 0;
            congrats = {
                title: '¡Día ' + finishedDay + ' completado!',
                msg: 'Has terminado el Día ' + finishedDay + ' de la Novena de Aguinaldos. El Día ' + nextDay + ' ya está desbloqueado: puedes continuar o elegirlo en el selector de días.'
            };
        } else {
            this._aguinaldoPos = total;
            this._aguinaldoStep = 0;
            congrats = {
                title: '¡Novena completada!',
                msg: 'Has rezado los nueve días de la Novena de Aguinaldos junto a María y José camino de Belén. ¡Felicitaciones!'
            };
        }
        this._aguinaldoSave();
        this._rerenderAguinaldo(nov, seasonal);
        if (congrats && typeof LumenUI !== 'undefined' && LumenUI.celebrate) {
            LumenUI.celebrate(congrats.title, congrats.msg);
        }
    },
    aguinaldoPrev: function() {
        const cur = this._aguinaldoCurrent();
        if (!cur) return;
        const nov = cur.nov;
        if (this._aguinaldoStep > 0) {
            this._aguinaldoStep--;
        } else if (this._aguinaldoPos > 0) {
            this._aguinaldoPos--;
            this._aguinaldoStep = this._aguinaldoSteps(nov).length - 1;
        }
        this._aguinaldoSave();
        this._rerenderAguinaldo(nov, cur.seasonal);
    },
    aguinaldoRestart: function() {
        const cur = this._aguinaldoCurrent();
        if (!cur) return;
        this._aguinaldoPos = 0;
        this._aguinaldoStep = 0;
        this._aguinaldoSave();
        this._rerenderAguinaldo(cur.nov, cur.seasonal);
    },
    goToDay: function(dayNum, force) {
        // En Aguinaldos el selector de días solo abre un día si el anterior
        // está completado. El banner litúrgico («Ir al día de hoy») pasa
        // force=true para conservar su acceso directo al día corriente.
        const cur = this._aguinaldoCurrent();
        if (cur) {
            const total = cur.nov.days.length;
            const target = Math.max(1, Math.min(total, dayNum));
            if (!force && !this._aguinaldoCanOpen(cur.nov, target)) {
                if (typeof LumenUI !== 'undefined' && LumenUI.showToast) {
                    LumenUI.showToast('Completa primero el Día ' + (target - 1) + ' para desbloquear el Día ' + target + '.', 'error');
                }
                return;
            }
            this._aguinaldoPos = target - 1;
            this._aguinaldoStep = 0;
            this._aguinaldoSave();
            this._rerenderAguinaldo(cur.nov, cur.seasonal);
            return;
        }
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
        if (seasonal) this._aguinaldoInit(nov, seasonal);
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
                const shareBtn = (typeof LumenShare !== 'undefined' && LumenShare.buttonHTML)
                    ? LumenShare.buttonHTML('LumenShare.aguinaldoDia(' + d.day + ')', 'Compartir imagen del día')
                    : '';
                const readingsBtn = (isoDate && typeof EvangelioView !== 'undefined' && EvangelioView.openDate)
                    ? `<button type="button" class="btn" onclick="EvangelioView.openDate('${isoDate}')" aria-label="Ver las lecturas de la Misa del ${d.dateLabel || 'día ' + d.day}">Lecturas de la Misa</button>`
                    : '';
                dayActions = `<div class="aguinaldo-day-actions">${shareBtn}${readingsBtn}</div>`;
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

        // En Aguinaldos la «Oración para todos los días» abre cada día en el
        // recorrido paso a paso; no se repite en la preparación de abajo.
        const commonList = seasonal
            ? (nov.commonPrayers || []).filter(function(p) { return String(p.title || '').toLowerCase().indexOf('todos los días') < 0; })
            : (nov.commonPrayers || []);
        const common = commonList.map(function(p) {
            return `<details class="si-details"><summary>${p.title}</summary><div class="reading-surface glos-def">${String(p.text || '').replace(/\n/g, '<br>')}</div></details>`;
        }).join('');

        const finals = (nov.finalPrayers || []).map(function(p) {
            return `<details class="si-details"><summary>${p.title}</summary><div class="reading-surface glos-def">${String(p.text || '').replace(/\n/g, '<br>')}</div></details>`;
        }).join('');

        const introHTML = `<section class="formacion-hero compact reveal">
                <p class="novena-intro">${nov.introduction}</p>
            </section>`;
        // Aguinaldos: un paso por pantalla (como los planes litúrgicos y el
        // Rosario), con contador, barra y Anterior/Siguiente. Debajo de la
        // navegación va la barra fija de acciones del día (imagen y lecturas),
        // fuera del paso para que persista al cambiar de reflexión. Arriba
        // va el selector de días: solo se abre un día si completaste el
        // anterior. Debajo del recorrido solo quedan el comentario breve
        // de las Misas y las fuentes.
        const stepSection = seasonal ? `<section class="novena-block reveal" aria-label="Recorrido paso a paso de la Novena de Aguinaldos">
                <div class="rosario-stage">
                    <div id="aguinaldo-day-nav" class="aguinaldo-day-nav" role="group" aria-label="Selecciona el día de la novena">${this._aguinaldoDayNavHTML(nov)}</div>
                    <div id="aguinaldo-step" class="plan-step">${this._aguinaldoStepHTML(nov, seasonal)}</div>
                    <nav class="flat-nav" id="aguinaldo-nav" aria-label="Avanza por la novena"${this._aguinaldoPos >= nov.days.length ? ' style="display:none"' : ''}>
                        <button id="aguinaldo-prev-btn" class="btn btn-outline" ${(this._aguinaldoPos <= 0 && this._aguinaldoStep <= 0) ? 'disabled' : ''} onclick="NovenasView.aguinaldoPrev()">← Anterior</button>
                        <button id="aguinaldo-next-btn" class="btn btn-primary" onclick="NovenasView.aguinaldoNext()">${this._aguinaldoNextLabel(nov)}</button>
                    </nav>
                    <div id="aguinaldo-persist-actions" class="aguinaldo-day-actions aguinaldo-persist-actions" aria-label="Acciones del día"${this._aguinaldoPos >= nov.days.length ? ' style="display:none"' : ''}>${this._aguinaldoPersistActionsHTML(nov, seasonal)}</div>
                </div>
            </section>` : '';

        return `
        <div class="view">
            <h1 class="sr-only">${nov.title}</h1>
            <header class="formacion-mhead reveal">
                <button class="btn btn-icon" onclick="NovenasView.back()" aria-label="Volver a novenas">←</button>
                <div class="fm-title"><span class="fm-mod">${LumenIcons.novenas}${nov.title}</span>${seasonal ? `<span id="aguinaldo-counter" class="fm-count">Día ${Math.min(this._aguinaldoPos + 1, nov.days.length)} / ${nov.days.length}</span>` : ''}
                    <span class="fm-progress"><i id="novena-bar" style="width:${pct}%"></i></span>
                </div>
                <div class="fm-actions">${this.favHeart('novenas', nov.id, nov.title, 'Novenas')}</div>
            </header>
            ${seasonal ? this._seasonalBannerHTML(nov, seasonal) : introHTML}
            ${stepSection}
            ${seasonal ? introHTML : ''}
            ${seasonal || !common ? '' : `<section class="novena-block reveal"><h3>Oraciones iniciales</h3>${common}</section>`}
            ${seasonal ? '' : `<section class="novena-block reveal">
                <h3>Los ${nov.days.length} días</h3>
                <div class="novena-days">${days}</div>
            </section>`}
            ${seasonal || !finals ? '' : `<section class="novena-block reveal"><h3>Oraciones finales</h3>${finals}</section>`}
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