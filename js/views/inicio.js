const InicioView = {
    // Metadatos mínimos para el módulo sugerido del día. Evitamos cargar
    // formacion_data.js (≈0,8 MB) solo para pintar una tarjeta en Inicio.
    // Mantener en sintonía con FORMACION_DATA.modules; se excluyen glosario y faq.
    _formacionSugerencias: [
        { id: 'introduccion', title: 'Introducción a la Fe', description: 'Fundamentos del catolicismo y primeros pasos en la fe' },
        { id: 'catecismo', title: 'Catecismo', description: 'Enseñanzas fundamentales de la Iglesia Católica' },
        { id: 'liturgia', title: 'Liturgia y Sacramentos', description: 'Los siete sacramentos y la vida litúrgica de la Iglesia' },
        { id: 'apologetica', title: 'Apologética', description: 'Defensa razonada de la fe católica' },
        { id: 'santos', title: 'Santos y Vidas Ejemplares', description: 'Historias de santos y modelos de vida cristiana' },
        { id: 'moral', title: 'Moral y Vida en Cristo', description: 'Conciencia, virtudes, mandamientos y perdón: vivir la fe en lo concreto de cada día' },
        { id: 'doctrina-social', title: 'Doctrina Social de la Iglesia', description: 'El amor de Cristo aplicado a la familia, el trabajo, la política y la casa común' },
        { id: 'vocacion', title: 'Vocación y Propósito', description: 'Descubre para qué te creó Dios y cómo discernir tu camino' },
        { id: 'virgen', title: 'La Virgen María', description: 'María en la Escritura, los dogmas marianos, el Rosario y el camino de amor hacia Jesús' },
        { id: 'mundo-actual', title: 'Fe y Mundo Actual', description: 'Vivir, razonar y dar testimonio de la fe en las redes, la ciencia y la cultura' }
    ],
    init: function() {
        // Cumpleañero de hoy (vía RPC, no depende de RLS de profiles)
        this.loadHoyBirthday();
        // Refrescar estado de notificaciones push
        if (typeof LumenPush !== 'undefined' && LumenPush.aplicarEstadoUI) LumenPush.aplicarEstadoUI();
    },
    loadHoyBirthday: function() {
        if (!LumenAuth.currentUser) return;
        LumenData.loadBirthdays(0).then(list => {
            const container = document.getElementById('cumple-hoy-box');
            if (!container) return;
            const hoy = new Date();
            const todayDay = String(hoy.getDate()).padStart(2, '0');
            const todayMonth = String(hoy.getMonth() + 1).padStart(2, '0');
            const celebrantes = list.filter(c => String(c.mes).padStart(2, '0') === todayMonth && String(c.dia).padStart(2, '0') === todayDay);
            if (celebrantes.length === 0) {
                container.classList.add('v-hide');
                return;
            }
            container.classList.remove('v-hide');
            container.innerHTML = `
                <div class="bento-title v-txt-error" >${LumenIcons.sparkles} ¡Hoy es un día especial!</div>
                <p style="font-size: 16px; color: var(--texto-oscuro); margin:0;">Hoy cumple años: <strong>${LumenUI.escapeHTML(celebrantes.map(c => c.nombre).join(', '))}</strong>. ¡Dedícale un momento de oración y envíale un saludo!</p>
            `;
        });
    },
    _formacionSugerida: function() {
        const mods = this._formacionSugerencias || [];
        if (!mods.length) return null;
        const hoy = new Date();
        const inicio = Date.UTC(hoy.getFullYear(), 0, 0);
        const actual = Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
        const diaDelAno = Math.floor((actual - inicio) / 86400000);
        return mods[(diaDelAno - 1) % mods.length] || mods[0];
    },
    // Aviso destacado de la Novena de Aguinaldos en el inicio (diciembre,
    // hora de Caracas): del 1 al 14 muestra la cuenta regresiva hasta el 15
    // (sin botón de comenzar); del 15 al 24 la novena está habilitada.
    _aguinaldoHomeHero: function() {
        const ve = (typeof NovenasView !== 'undefined' && NovenasView._veTodayParts) ? NovenasView._veTodayParts() : null;
        const now = new Date();
        const month = ve ? ve.month : now.getMonth() + 1;
        const day = ve ? ve.day : now.getDate();
        if (month !== 12 || day > 24) return '';
        const stars = '<span class="aguinaldo-star s1" aria-hidden="true">✦</span><span class="aguinaldo-star s2" aria-hidden="true">✦</span><span class="aguinaldo-star s3" aria-hidden="true">✦</span>';
        if (day < 15) {
            const faltan = 15 - day;
            const unidad = faltan === 1 ? 'día' : 'días';
            return `<section class="aguinaldo-home-hero reveal" aria-label="Cuenta regresiva para las Misas de Aguinaldo">
            ${stars}
            <div class="aguinaldo-home-hero-copy">
                <span class="aguinaldo-home-eyebrow">✦ Misas de Aguinaldo ✦</span>
                <h2>Cuenta regresiva para las Misas de Aguinaldo</h2>
                <p>Faltan <strong>${faltan} ${unidad}</strong> para que se habilite la Novena de Aguinaldos el 15 de diciembre. Prepara el pesebre en familia y espera, junto a María y José, la llegada del Niño Jesús.</p>
                <div class="aguinaldo-countdown" aria-hidden="true"><strong>${faltan}</strong><span>${unidad}<br>para el 15 de diciembre</span></div>
            </div>
        </section>`;
        }
        const n = Math.min(9, Math.max(1, day - 15));
        const shareBtn = (typeof LumenShare !== 'undefined' && LumenShare.buttonHTML)
            ? LumenShare.buttonHTML('LumenShare.aguinaldoDia(' + n + ')', 'Compartir imagen del día')
            : '';
        return `<section class="aguinaldo-home-hero reveal" aria-label="Novena de Aguinaldos">
            ${stars}
            <div class="aguinaldo-home-hero-copy">
                <span class="aguinaldo-home-eyebrow">✦ Misas de Aguinaldo ✦</span>
                <h2>¡Ya vivimos las Misas de Aguinaldo!</h2>
                <p>Camina día a día con María y José rumbo a Belén: oración, meditación y Gozos en un recorrido sencillo para rezar en familia al amanecer.</p>
            </div>
            <div class="aguinaldo-home-hero-actions">
                <button type="button" class="btn btn-primary" onclick="NovenasView.open('novena-aguinaldos')">Ir a la Novena</button>
                ${shareBtn}
            </div>
        </section>`;
    },
    // Aviso destacado de la Solemnidad/Fiesta del Día en el inicio (v91):
    // solo el día de la celebración; el resto del año no ocupa espacio.
    _celebracionHomeHero: function() {
        if (typeof resolverCelebracionDia !== 'function') return '';
        const now = new Date();
        const res = resolverCelebracionDia(now);
        if (!res || !res.principal || res.principal.clase === 'santo') return '';
        const p = res.principal;
        const iso = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
        const lecturasBtn = (typeof EvangelioView !== 'undefined' && EvangelioView.openDate)
            ? `<button type="button" class="btn" onclick="EvangelioView.openDate('${iso}')">Lecturas de la Misa</button>`
            : '';
        const shareBtn = (typeof LumenShare !== 'undefined' && LumenShare.buttonHTML)
            ? LumenShare.buttonHTML('LumenShare.santoDia()', 'Compartir imagen')
            : '';
        const conmem = res.conmemorado ? ` Hoy también celebramos a: ${res.conmemorado.titulo}.` : '';
        const body = `Hoy la Iglesia celebra a ${p.titulo}.${conmem} Lee su historia en el Devocional y prepárate para la Misa de hoy.`;
        return `<section class="celeb-home-hero reveal" aria-label="${p.etiqueta}: ${p.titulo}">
            <div class="celeb-home-hero-copy">
                <span class="celeb-home-eyebrow">${p.etiqueta}</span>
                <h2>${p.titulo}</h2>
                <p>${body}</p>
            </div>
            <img class="celeb-home-img" src="${p.imagen}" alt="" loading="lazy" onerror="this.remove()">
            <div class="celeb-home-actions">
                <button type="button" class="btn btn-primary" onclick="LumenRouter.navigateTo('devocional')">Ver en el Devocional</button>
                ${lecturasBtn}
                ${shareBtn}
            </div>
        </section>`;
    },
    openFormacion: function(id) {
        const abrir = function() {
            if (typeof FormacionView !== 'undefined' && FormacionView.go) FormacionView.go(id);
        };
        if (typeof LumenAssets !== 'undefined' && LumenAssets.ensure) {
            LumenAssets.ensure('formacion').then(abrir).catch(function() {
                if (typeof LumenUI !== 'undefined' && LumenUI.showToast) {
                    LumenUI.showToast('No se pudo abrir Formación. Revisa tu conexión.', 'error');
                }
            });
            return;
        }
        abrir();
    },
    _todayPanel: function() {
        const info = (typeof LumenUI !== 'undefined' && LumenUI.liturgicalInfo) ? LumenUI.liturgicalInfo(new Date()) : { seasonId: 'ordinario', label: 'Tiempo Ordinario' };
        const dayMap = { 0: 'gloriosos', 1: 'gozosos', 2: 'dolorosos', 3: 'gloriosos', 4: 'luminosos', 5: 'dolorosos', 6: 'gozosos' };
        const set = dayMap[new Date().getDay()] || 'gozosos';
        const setTitle = { gozosos: 'Gozosos', dolorosos: 'Dolorosos', gloriosos: 'Gloriosos', luminosos: 'Luminosos' }[set];
        const planId = ['adviento', 'navidad', 'cuaresma', 'pascua'].indexOf(info.seasonId) > -1 ? info.seasonId : null;
        const planTitle = planId ? { adviento: 'Adviento', navidad: 'Navidad', cuaresma: 'Cuaresma', pascua: 'Pascua' }[planId] : 'Planes litúrgicos';
        const _veA = (typeof NovenasView !== 'undefined' && NovenasView._veTodayParts) ? NovenasView._veTodayParts() : null;
        const _nowA = new Date();
        const _aMonth = _veA ? _veA.month : _nowA.getMonth() + 1;
        const _aDay = _veA ? _veA.day : _nowA.getDate();
        const _inAguinaldo = _aMonth === 12 && _aDay >= 1 && _aDay <= 24;
        const _aNum = (_inAguinaldo && _aDay >= 16) ? (_aDay - 15) : 0;
        const _aFaltan = 15 - _aDay;
        const aguinaldoCard = !_inAguinaldo ? '' : (_aDay < 15 ? `
                <div class="today-card" role="img" aria-label="Cuenta regresiva para la Novena de Aguinaldos: faltan ${_aFaltan} días">
                    <span class="today-icon">${LumenIcons.novenas}</span>
                    <span class="today-copy"><strong>Novena de Aguinaldos</strong><small>Faltan ${_aFaltan} ${_aFaltan === 1 ? 'día' : 'días'} · Se habilita el 15 de diciembre</small></span>
                </div>` : `
                <button class="today-card" type="button" onclick="NovenasView.open('novena-aguinaldos')" aria-label="Abrir la Novena de Aguinaldos">
                    <span class="today-icon">${LumenIcons.novenas}</span>
                    <span class="today-copy"><strong>Novena de Aguinaldos</strong><small>${_aNum ? 'Día ' + _aNum + ' de 9 · Misa de Aguinaldo de hoy' : 'Hoy se habilita la Novena de Aguinaldos'}</small></span>
                    <span class="today-arrow">→</span>
                </button>`);
        const recent = (typeof LumenUI !== 'undefined' && LumenUI.recentHTML) ? LumenUI.recentHTML(3) : '';
        const streak = (typeof LumenUI !== 'undefined' && LumenUI.streakChipHTML) ? LumenUI.streakChipHTML() : '';
        const formacion = this._formacionSugerida();
        const formacionCard = formacion ? `
                <button class="today-card today-card-formacion" type="button" onclick="InicioView.openFormacion('${formacion.id}')" aria-label="Formación de hoy: ${LumenUI.escapeHTML(formacion.title)}" title="${LumenUI.escapeHTML(formacion.description)}">
                    <span class="today-icon">${LumenIcons.catecismo}</span>
                    <span class="today-copy"><strong>Formación de hoy</strong><small>${LumenUI.escapeHTML(formacion.title)}</small></span>
                    <span class="today-arrow">→</span>
                </button>` : `
                <button class="today-card" type="button" onclick="LumenRouter.navigateTo('formacion')">
                    <span class="today-icon">${LumenIcons.catecismo}</span>
                    <span class="today-copy"><strong>Formación</strong><small>Crece en la fe a tu ritmo</small></span>
                    <span class="today-arrow">→</span>
                </button>`;
        return `<section class="today-panel reveal" aria-label="Resumen de hoy">
            <div class="today-head">
                <div>
                    <span class="section-kicker">Hoy</span>
                    <h2 class="today-title">Tu día de fe, <em>en un vistazo</em></h2>
                </div>
                <div class="today-actions">${streak}<span class="liturgical-badge ${info.cls}"><span class="lit-dot" style="background:${info.color}"></span>${info.label}</span></div>
            </div>
            <div class="today-grid">
                ${aguinaldoCard}
                <button class="today-card" type="button" onclick="LumenRouter.navigateTo('evangelio')">
                    <span class="today-icon">${LumenIcons.book}</span>
                    <span class="today-copy"><strong>Evangelio del día</strong><small>Palabra y reflexión</small></span>
                    <span class="today-arrow">→</span>
                </button>
                <button class="today-card" type="button" onclick="RosarioView.pick('${set}')">
                    <span class="today-icon">${LumenIcons.rosario}</span>
                    <span class="today-copy"><strong>Rosario de hoy</strong><small>Misterios ${setTitle}</small></span>
                    <span class="today-arrow">→</span>
                </button>
                <button class="today-card" type="button" onclick="PlanesView.${planId ? "open('" + planId + "')" : "back()"}">
                    <span class="today-icon">${LumenIcons.compass}</span>
                    <span class="today-copy"><strong>${planTitle}</strong><small>${planId ? 'Continúa tu camino' : 'Adviento, Navidad, Cuaresma y Pascua'}</small></span>
                    <span class="today-arrow">→</span>
                </button>
                ${formacionCard}
            </div>
            ${recent}
        </section>`;
    },

    render: function() {
        const isMember = LumenAuth.isMember;

        if (!LumenAuth.currentUser) {
            // Visitante sin cuenta: solo contenido devocional, abierto tal
            // como siempre. La vida interna de la comunidad (actividades,
            // avisos, intenciones…) vive tras iniciar sesión como miembro.
            const frase = (typeof obtenerFraseDelDia === 'function') ? obtenerFraseDelDia() : { frase: "Dios nos ama y nos acompaña siempre.", autor: "Lumen" };
            const devocionales = [
                { view: 'evangelio', icon: 'book', title: 'Evangelio del día', desc: 'Lecturas, salmo y Evangelio de hoy.' },
                { view: 'devocional', icon: 'compass', title: 'Devocional', desc: 'Pasaje, santo y reflexión de cada día.' },
                { view: 'rosario', icon: 'rosario', title: 'Rosario', desc: 'Reza paso a paso, con coronillas.' },
                { view: 'oraciones', icon: 'oraciones', title: 'Oraciones', desc: 'Para cada momento de la vida.' },
                { view: 'formacion', icon: 'catecismo', title: 'Formación', desc: 'Catecismo y vida cristiana, a tu ritmo.' },
                { view: 'novenas', icon: 'novenas', title: 'Novenas', desc: 'Nueve días de oración y confianza.' },
                { view: 'planes', icon: 'compass', title: 'Planes litúrgicos', desc: 'Adviento, Navidad, Cuaresma y Pascua.' },
                { view: 'offline', icon: 'download', title: 'Descargas', desc: 'Lleva tu oración sin conexión.' }
            ];
            const devocionalHTML = devocionales.map(function(d) {
                const icon = (typeof LumenIcons !== 'undefined' && LumenIcons[d.icon]) ? LumenIcons[d.icon] : '';
                return `<a href="${LumenRouter.hrefFor([d.view])}" data-view="${d.view}" class="module-link">
                    <span class="module-icon">${icon}</span>
                    <span class="module-info"><h3>${d.title}</h3><p>${d.desc}</p></span>
                    <span class="module-arrow" aria-hidden="true">→</span>
                </a>`;
            }).join('');
            return `
                <div class="view">
                    <div class="v-header reveal">
                        <h1 class="v-title">¡Bienvenido a <em>LUMEN</em>!</h1>
                        <p class="v-sub">Tu espacio diario de oración: el Evangelio de hoy, el devocional, el rosario y formación para caminar con Dios.</p>
                    </div>

                    ${this._aguinaldoHomeHero()}
                    ${this._celebracionHomeHero()}
                    ${this._todayPanel()}

                    <div class="bento-grid v-stagger">
                        <div class="bento-box bento-large reveal" style="background: var(--gradiente-lumen); justify-content: center; text-align: center; padding: 40px;">
                            <div class="bento-title on-gradient v-jcc" >
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="28" height="28"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>
                                <span style="font-size: 22px;">Friendly Reminder</span>
                            </div>
                            <div class="v-flex1 v-flex v-flex-col v-jcc" >
                                <p class="verse-text-large on-gradient" style="font-size: 28px; font-style: italic; font-weight: 300; margin-bottom: 24px; line-height: 1.45;">"${frase.frase}"</p>
                                <cite class="on-gradient" style="font-size: 16px; font-weight: 600; opacity: 0.9; text-transform: uppercase; letter-spacing: 2px;">(${frase.autor})</cite>
                                <button class="btn btn-outline btn-block on-gradient" style="max-width: 280px; margin: 32px auto 0;" onclick="LumenRouter.navigateTo('devocional')">${LumenIcons.oraciones} Mira el pasaje y santo de hoy</button>
                                <div class="v-mt12" >
                                    ${LumenShare.buttonHTML('LumenShare.friendlyReminder()', 'Compartir imagen')}
                                </div>
                            </div>
                        </div>

                        <div class="bento-box bento-tall reveal reveal-delay-1">
                            <div class="bento-title">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="24" height="24"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>
                                Explora LUMEN
                            </div>
                            <div class="modules-grid">
                                ${devocionalHTML}
                            </div>
                        </div>

                        <div class="bento-box reveal reveal-delay-2">
                            <div class="bento-title">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="24" height="24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
                                Mis favoritos
                            </div>
                            <p>Vuelve a las oraciones y contenidos que guardaste en este dispositivo.</p>
                            <button class="btn btn-primary btn-block v-mtauto"  onclick="LumenRouter.navigateTo('favoritos')">Ver favoritos</button>
                        </div>

                        <div class="bento-box reveal reveal-delay-3">
                            <div class="bento-title">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="24" height="24"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>
                                Examen de conciencia
                            </div>
                            <p>Una pausa serena para revisar tu día y prepararte para la confesión.</p>
                            <button class="btn btn-primary btn-block v-mtauto"  onclick="LumenRouter.navigateTo('examen')">Hacer examen</button>
                        </div>

                        <div class="bento-box reveal">
                            <div class="bento-title">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="24" height="24"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
                                Acceso para miembros
                            </div>
                            <p>Si ya formas parte de la comunidad, inicia sesión para ver tus avisos, actividades y recursos.</p>
                            <div class="btn-row">
                                <button class="btn btn-primary" onclick="LumenUI.openModal('login-modal')">Iniciar sesión</button>
                            </div>
                        </div>
                    </div>
                </div>
            `;
        }

        const user = LumenAuth.userProfile || {};
        const firstName = LumenUI.escapeHTML((user.nombre?.split(' ')[0] || 'Hermano(a)'));
        
        // Saludo Dinámico
        const hour = new Date().getHours();
        let greeting = "¡Buenas noches";
        if (hour >= 6 && hour < 12) greeting = "¡Buenos días";
        else if (hour >= 12 && hour < 19) greeting = "¡Buenas tardes";

        let tenureMessage = "¡Nos alegra mucho que estés aquí! Eres nuevo en la plataforma.";
        if (user.juvemar_status === 'Pertenece' && user.juvemar_tiempo) {
            const since = new Date(user.juvemar_tiempo + "-01T00:00:00");
            const now = new Date();
            let months = (now.getFullYear() - since.getFullYear()) * 12 + (now.getMonth() - since.getMonth());
            if (months < 0) months = 0;
            let years = Math.floor(months / 12);
            let remMonths = months % 12;
            let timeStr = "";
            if (years > 0) timeStr += `${years} ${years === 1 ? 'año' : 'años'}`;
            if (remMonths > 0) {
                if (years > 0) timeStr += " y ";
                timeStr += `${remMonths} ${remMonths === 1 ? 'mes' : 'meses'}`;
            }
            if (years === 0 && remMonths === 0) tenureMessage = "¡Recién comenzaste tu camino en Juvemar este mes! Bienvenido.";
            else tenureMessage = `Llevas <strong>${timeStr}</strong> en Juvemar. ¡Gracias por tu compromiso!`;
        } else if (user.juvemar_status === 'Nuevo') {
            tenureMessage = `¡Bienvenido a la familia Juvemar! Estamos felices de tenerte aquí.`;
        }

        const fraseDelDia = (typeof obtenerFraseDelDia === 'function') ? obtenerFraseDelDia() : { frase: "Dios nos ama y nos acompaña siempre.", autor: "Lumen" };

        let upcomingEventsHTML = '';
        const upcoming = LumenData.upcomingEventos(3);
        if (upcoming.length === 0) {
            upcomingEventsHTML = '<p class="v-muted v-m0" >No hay actividades programadas.</p>';
        } else {
            upcoming.forEach(ev => {
                let dateStr = ev.tipo === 'recurrente' ? (ev.dia || '').substring(0,3) : (ev.fecha_inicio ? LumenUI.formatDate(ev.fecha_inicio).split(' ')[0] : 'Pronto');
                
                // Lógica Countdown
                let countdownHTML = '';
                if (ev.tipo === 'unico' && ev.fecha_inicio) {
                    const diff = new Date(ev.fecha_inicio) - new Date();
                    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
                    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
                    if (days > 0) countdownHTML = `<div class="countdown-timer">${LumenIcons.hourglass} Faltan ${days} días y ${hours} horas</div>`;
                    else if (days === 0 && hours > 0) countdownHTML = `<div class="countdown-timer">${LumenIcons.racha} ¡ES HOY! Faltan ${hours} horas</div>`;
                }

                upcomingEventsHTML += `
                    <div class="mini-event-card v-cpointer v-flex-col v-aifs v-gap5" onclick="LumenData.selectedEventId='${ev.id}'; LumenRouter.navigateTo('detalle')" >
                        <div class="v-flex v-gap15 v-fullw v-aic" >
                            <div class="mini-event-date">
                                <span>${dateStr}</span>
                                <small>${ev.tipo === 'recurrente' ? 'Semanal' : 'Único'}</small>
                            </div>
                            <div class="mini-event-info">
                                <h4>${LumenUI.escapeHTML(ev.titulo)}</h4>
                                <p>${LumenUI.escapeHTML((ev.descripcion || '').substring(0, 40))}...</p>
                            </div>
                        </div>
                        ${countdownHTML}
                    </div>
                `;
            });
        }

        let adminBox = '';
        if (isMember && !LumenAuth.isAdmin) {
            adminBox = `
                <div class="admin-request-box v-mt20" >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width: 32px; height: 32px; color: var(--warning); flex-shrink: 0;"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
                    <div class="v-flex1" >
                        <h4 class="is-warning-title v-mb5" >¿Quieres ayudar a coordinar?</h4>
                        <p class="v-muted-sm v-mb10" >Solicita ser administrador para añadir actividades y recursos.</p>
                        <button class="btn btn-primary" style="padding: 8px 20px; font-size: 13px;" onclick="LumenAuth.requestAdmin()">Solicitar Acceso</button>
                    </div>
                </div>
            `;
        }

        let juvemarInviteBox = '';
        const isGlobal = LumenAuth.currentUser && !LumenAuth.isMember && !LumenAuth.isAdmin;
        const esPendiente = LumenAuth.currentUser && LumenAuth.userProfile && LumenAuth.userProfile.status === 'pending';
        if (esPendiente) {
            juvemarInviteBox = `
            <div class="bento-box bento-wide warning-box reveal">
                <div class="bento-title is-warning v-jcc" >
                    ${Icons.alert} Tu solicitud está en espera de aprobación
                </div>
                <p class="v-txt-muted v-tac v-mv10" >Tu ingreso a Juvemar está pendiente: cuando el coordinador lo apruebe, las funciones de miembro se desbloquearán automáticamente en esta cuenta.</p>
            </div>`;
        } else if (isGlobal) {
            juvemarInviteBox = `
            <div class="bento-box bento-wide warning-box reveal">
                <div class="bento-title is-warning v-jcc" >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
                    ¿Deseas ser parte de LUMEN?
                </div>
                <p class="v-txt-muted v-tac v-mv10" >Únete a nuestra comunidad juvenil: formación, actividades, apostolado y vida fraterna.</p>
                <button class="btn btn-primary btn-block" style="max-width: 300px; margin: 0 auto;" onclick="LumenUI.openJuvemarJoin()">Quiero unirme</button>
            </div>`;
        }

        return `
            <div class="view">
                <div class="v-header reveal align-left v-tal v-aifs" >
                    <h1 class="v-title">${greeting}, <em>${firstName}</em>!</h1>
                    <p class="v-sub">${tenureMessage}</p>
                    <div class="v-flex v-gap10 v-owrap v-mt4" >
                        <span class="v-chip">${Icons.calendar} ${LumenData.eventos.length} Actividades</span>
                    </div>
                </div>

                ${this._aguinaldoHomeHero()}
                ${this._celebracionHomeHero()}
                ${this._todayPanel()}

                <div class="bento-grid v-stagger">
                    <div class="bento-box bento-large reveal" style="background: var(--gradiente-lumen); justify-content: center; text-align: center; padding: 40px;">
                        <div class="bento-title on-gradient v-jcc" >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="28" height="28"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>
                            <span style="font-size: 22px;">Friendly Reminder</span>
                        </div>
                        <div class="v-flex1 v-flex v-flex-col v-jcc" >
                            <p class="verse-text-large on-gradient" style="font-size: 28px; font-style: italic; font-weight: 300; margin-bottom: 24px; line-height: 1.45;">"${fraseDelDia.frase}"</p>
                            <cite class="on-gradient" style="font-size: 16px; font-weight: 600; opacity: 0.9; text-transform: uppercase; letter-spacing: 2px;">(${fraseDelDia.autor})</cite>
                            <button class="btn btn-outline btn-block on-gradient" style="max-width: 280px; margin: 32px auto 0;" onclick="LumenRouter.navigateTo('devocional')">${LumenIcons.oraciones} Mira el pasaje y santo de hoy</button>
                            <div class="v-mt12" >
                                ${LumenShare.buttonHTML('LumenShare.friendlyReminder()', 'Compartir imagen')}
                            </div>
                        </div>
                    </div>

                    <div class="bento-box bento-tall reveal reveal-delay-1">
                        <div class="bento-title">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="24" height="24"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
                            Próximas Actividades
                        </div>
                        <div class="v-flex v-flex-col v-gap15" >
                            ${upcomingEventsHTML}
                        </div>
                        <button class="btn btn-outline btn-block v-mtauto"  onclick="LumenRouter.navigateTo('actividades')">Ver todas</button>
                    </div>

                    <div class="bento-box bento-wide danger-box reveal v-hide" id="cumple-hoy-box" ></div>

                    <div class="bento-box reveal" data-push-card>
                        <div class="bento-title">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="24" height="24"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>
                            Activa Notificaciones
                        </div>
                        <p>Recibe los recordatorios de las actividades y los avisos importantes directamente en este dispositivo.</p>
                        <button class="btn btn-primary btn-block v-mtauto"  data-push-action onclick="LumenPush.activarNotificaciones()">${Icons.bell} Activar Avisos</button>
                    </div>

                    <div class="bento-box reveal reveal-delay-2">
                        <div class="bento-title">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="24" height="24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
                            Muro de Intenciones
                        </div>
                        <p>Oremos unos por otros. Comparte tu intención.</p>
                        <button class="btn btn-primary btn-block v-mtauto"  onclick="LumenRouter.navigateTo('intenciones')">Ir al Muro</button>
                    </div>

                    ${isMember ? `<div class="bento-box reveal reveal-delay-3">
                        <div class="bento-title">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="24" height="24"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>
                            Recursos
                        </div>
                        <p>Material de formación, oraciones y guías de retiro.</p>
                        <button class="btn btn-primary btn-block v-mtauto"  onclick="LumenRouter.navigateTo('recursos')">Ir a Recursos</button>
                    </div>` : ''}
                    
                    ${juvemarInviteBox}
                    ${adminBox ? `<div class="bento-box bento-wide reveal">${adminBox}</div>` : ''}
                </div>
            </div>
        `;
    }
};