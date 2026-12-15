const LumenUI = {
    audioCtx: null,
    escapeHTML: function(str) { return String(str ?? '').replace(/[&<>"']/g, function(c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); },
    sanitizeUrl: function(value) {
        try {
            const u = new URL(String(value ?? ''), window.location.origin);
            if (!/^https?:$/.test(u.protocol)) return '';
            return u.href;
        } catch (e) { return ''; }
    },
    dataAttr: function(o) { return JSON.stringify(o === undefined ? null : o).replace(/"/g, '&quot;').replace(/'/g, '&#39;'); },
    attrOf: function(el, name) {
        try { return JSON.parse((el.getAttribute(name) || '').replace(/&quot;/g, '"')); }
        catch (e) { return el.getAttribute(name) || ''; }
    },
    _regEsc: function(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); },
    prose: function(text) {
        let out = this.escapeHTML(text || '');
        if (typeof LUMEN_GLOS_LINKS === 'undefined') return out;
        for (let i = 0; i < LUMEN_GLOS_LINKS.length; i++) {
            const l = LUMEN_GLOS_LINKS[i];
            const re = new RegExp('\\b(' + this._regEsc(l.term) + ')\\b', 'gi');
            const href = (typeof LumenRouter !== 'undefined') ? LumenRouter.hrefFor(l.to, l.query) : ('#/' + l.to.join('/') + (l.query ? '?' + l.query : ''));
            out = out.replace(re, function(match) {
                return '<a class="glos-link" href="' + href + '">' + match + '</a>';
            });
        }
        return out;
    },
    breadcrumb: function(items) {
        const arr = (items || []).filter(function(it) { return it && it.label; });
        const lis = arr.map(function(it, i) {
            const last = i === arr.length - 1;
            if (!last && it.href) {
                return '<li><a href="' + this.escapeHTML(it.href) + '">' + this.escapeHTML(it.label) + '</a></li>';
            }
            return '<li><span class="crumb-now">' + this.escapeHTML(it.label) + '</span></li>';
        }, this).join('');
        if (!lis) return '';
        return '<nav class="vcrumbs" aria-label="Ruta de navegación"><ol>' + lis + '</ol></nav>';
    },
    relatedHTML: function(key) {
        if (typeof LUMEN_RELATED === 'undefined') return '';
        const seen = {};
        const links = [];
        const push = function(list) {
            (list || []).forEach(function(l) {
                if (!l) return;
                const href = (typeof LumenRouter !== 'undefined') ? LumenRouter.hrefFor(l.parts) : ('#/' + (l.parts || []).map(encodeURIComponent).join('/'));
                if (seen[href]) return;
                seen[href] = true;
                links.push({ href: href, label: l.label, icon: l.icon, query: l.query });
            });
        };
        push(LUMEN_RELATED[key]);
        if (typeof LUMEN_RELATED_DEFAULT !== 'undefined') {
            push(LUMEN_RELATED_DEFAULT[String(key).split(':')[0]]);
        }
        if (!links.length) return '';
        const cards = links.map(function(l) {
            const icon = (typeof LumenIcons !== 'undefined' && LumenIcons[l.icon]) ? LumenIcons[l.icon] : '';
            const href = l.href + (l.query ? '?' + l.query : '');
            return '<a class="rel-card" href="' + this.escapeHTML(href) + '">'
                + (icon ? '<span class="rel-icon">' + icon + '</span>' : '')
                + '<span class="rel-label">' + this.escapeHTML(l.label) + '</span>'
                + '<span class="rel-arrow">→</span>'
                + '</a>';
        }, this).join('');
        return '<section class="related-block reveal"><h4>Seguir explorando</h4><div class="rel-grid">' + cards + '</div></section>';
    },
    sanitizeImageUrl: function(value) {
        const v = String(value ?? '').trim();
        if (!v) return '';
        if (/^data:image\/(?:png|jpeg|webp|gif|x-icon);base64,/i.test(v)) {
            if (v.length > 5000000) return '';
            return v;
        }
        try {
            const u = new URL(v);
            if (!/^https?:$/.test(u.protocol)) return '';
            u.hash = '';
            return u.href;
        } catch { return ''; }
    },
    playSound: function() {
        try {
            if (!this.audioCtx) this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            const o = this.audioCtx.createOscillator();
            const g = this.audioCtx.createGain();
            o.connect(g); g.connect(this.audioCtx.destination);
            o.frequency.value = 600; o.type = 'triangle';
            g.gain.setValueAtTime(0.08, this.audioCtx.currentTime);
            g.gain.exponentialRampToValueAtTime(0.0001, this.audioCtx.currentTime + 0.05);
            o.start(); o.stop(this.audioCtx.currentTime + 0.05);
        } catch(e) {}
    },
    openModal: function(modalId) {
        const modal = document.getElementById(modalId);
        if (!modal) return;
        if (modal.classList.contains('active')) return;
        if (modalId === 'register-modal') this._resetRegister();
        this.closeDrawer(false);
        this.closeDropdowns();
        this.closePrayerSheet(false);
        this._lastFocused = document.activeElement;
        modal.classList.add('active');
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        if (!modal.getAttribute('aria-label')) {
            const title = modal.querySelector('.modal-title, h2, h3');
            modal.setAttribute('aria-label', title ? title.textContent.trim().slice(0, 120) : '');
        }
        document.body.classList.add('modal-open');
        const first = modal.querySelector('input:not([readonly]):not([type="hidden"]), textarea, select, [tabindex]:not([tabindex="-1"])');
        if (first) { try { window.setTimeout(function() { first.focus({ preventScroll: true }); }, 60); } catch(e) {} }
    },
    closeModal: function(modalId) {
        const modal = document.getElementById(modalId);
        if (!modal) return;
        modal.classList.remove('active');
        const form = modal.querySelector('form');
        if (form) form.reset();
        if (modalId === 'register-modal') {
            this._resetRegister();
            try { sessionStorage.removeItem('lumen-register-draft'); } catch (e) {}
        }
        if (!document.querySelector('.modal-overlay.active')) document.body.classList.remove('modal-open');
        const prev = this._lastFocused;
        this._lastFocused = null;
        if (prev && document.contains(prev)) { try { prev.focus({ preventScroll: true }); } catch(e) {} }
    },
    openAdminModal: function(title, contentHTML) {
        document.getElementById('admin-modal-title').innerText = title;
        document.getElementById('admin-modal-content').innerHTML = contentHTML;
        this.openModal('admin-modal');
    },
    requireMember: function(action) {
        if (!LumenAuth.currentUser) {
            this.showToast('Debes iniciar sesión para continuar.', 'error');
            this.openModal('login-modal');
            return false;
        }
        if (!LumenAuth.isMember) {
            if (LumenAuth.userProfile && LumenAuth.userProfile.status === 'pending') {
                this.showToast('Tu solicitud está en espera de aprobación. Se desbloqueará automáticamente al aprobarse.', 'error');
            } else {
                this.showToast('Debes ser miembro de Juvemar para continuar.', 'error');
                LumenAuth.requestJuvemarMembership();
            }
            return false;
        }
        return true;
    },
    showToast: function(message, type = 'success') {
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.setAttribute('role', 'status');
        toast.innerHTML = `${type === 'success' ? Icons.check_circle : Icons.alert} <span>${this.escapeHTML(message)}</span>`;
        const container = document.getElementById('toast-container');
        if (container.firstElementChild) {
            container.firstElementChild.remove();
        }
        container.appendChild(toast);
        setTimeout(() => toast.classList.add('fade-out'), 3000);
        setTimeout(() => toast.remove(), 3400);
        toast.addEventListener('click', () => {
            toast.classList.add('fade-out');
            setTimeout(() => toast.remove(), 250);
        });
    },
    // ------------------------------------------------------------------
    // Aviso de NUEVA ACTUALIZACIÓN (PWA)
    // ------------------------------------------------------------------
    // Detección: cuando hay un nuevo deploy, el Service Worker nuevo toma control
    // de la página (skipWaiting + clients.claim) y dispara 'controllerchange' en
    // app.js. Allí se persiste lumen_update_pending y se llama a mostrarBanner().
    // El aviso se guarda en localStorage para que, si el usuario lo cierra sin
    // recargar, reaparezca en la próxima sesión hasta que presione "Recargar".
    _bannerActMostrado: false,
    mostrarBannerActualizacion: function() {
        const banner = document.getElementById('pwa-update-banner');
        if (!banner) return;
        if (this._bannerActMostrado) return;
        this._bannerActMostrado = true;
        // El botón abre la ventana de novedades; desde allí se confirma la
        // actualización (que limpia el pendiente y recarga).
        const reloadBtn = document.getElementById('pwa-update-reload-btn');
        if (reloadBtn) reloadBtn.onclick = () => this.mostrarNovedades({ desdeActualizacion: true });
        banner.style.display = 'block';
    },
    cerrarBannerActualizacion: function() {
        const banner = document.getElementById('pwa-update-banner');
        if (banner) banner.style.display = 'none';
        // Se deja lumen_update_pending intacto: así vuelve a aparecer en la
        // próxima sesión hasta que el usuario presione "Recargar".
    },
    recargarActualizacion: function() {
        try { localStorage.removeItem('lumen_update_pending'); } catch (e) {}
        try { localStorage.setItem('lumen_seen_app_version', this.APP_VERSION); } catch (e) {}
        location.reload();
    },
    // ------------------------------------------------------------------
    // Ventana de NOVEDADES (permanente, en toda actualización)
    // ------------------------------------------------------------------
    // Cómo funciona SIEMPRE:
    // 1) Al detectar una nueva versión, el banner de actualización invita a
    //    "Ver novedades": se abre esta ventana con la lista de cambios y el
    //    botón "Actualizar ahora" recarga la app ya actualizada.
    // 2) Si la app se actualiza sin pasar por el banner (p. ej. al reabrirla),
    //    al arrancar se muestra una sola vez la ventana de la nueva versión.
    // Para cada release: sube APP_VERSION (en sintonía con el CACHE de sw.js)
    // y agrega su entrada en _novedadesPorVersion con los cambios vistos
    // desde el punto de vista del usuario.
    APP_VERSION: 'v97',
    _novedadesPorVersion: {
        'v97': {
            title: '¡LUMEN se actualiza!',
            subtitle: 'Esto es lo nuevo que encontrarás hoy:',
            items: [
                '<strong>Gozos de la Novena de Aguinaldos, tal como se rezan:</strong> ahora el coro completo —«Dulce Jesús mío, mi niño adorado, ¡ven a nuestras almas! ¡Ven, no tardes tanto!»— se repite antes de cada estrofa, con el texto corrido en párrafos: «Rey de las naciones», «Ábranse los cielos» y «Tú te hiciste Niño».'
            ]
        },
        'v96': {
            title: '¡LUMEN se actualiza!',
            subtitle: 'Esto es lo nuevo que encontrarás hoy:',
            items: [
                '<strong>Nueva meditación de la Novena de Aguinaldos:</strong> cada día reflexiona un valor para esperar al Niño Dios —la reconciliación, la comprensión, el respeto, la sinceridad, el diálogo, la sencillez, la generosidad, la fe y la esperanza, y el amor—, con una propuesta concreta para vivirlo en familia.',
                '<strong>Nuevo orden al rezar:</strong> después de la «Oración para todos los días» van ahora la oración a la Santísima Virgen y la oración a San José, y luego la meditación del día.',
                '<strong>Gozos en versión corta:</strong> el rezo de los Gozos ahora trae el coro «¡Ven a nuestras almas! ¡Ven, no tardes tanto!» con tres estrofas: «Rey de las naciones», «Ábranse los cielos» y «Tú te hiciste Niño».'
            ]
        },
        'v95': {
            title: '¡LUMEN se actualiza!',
            subtitle: 'Esto es lo nuevo que encontrarás hoy:',
            items: [
                '<strong>Cuenta regresiva para las Misas de Aguinaldo:</strong> en diciembre verás cuántos días faltan para el 15, cuando la Novena de Aguinaldos queda habilitada hasta el 24.',
                '<strong>Lecturas y Meditación en una sola imagen:</strong> al compartir el Evangelio del día, cada lectura y la meditación se generan en una única imagen, con el texto acomodado para caber completo.'
            ]
        },
        'v94': {
            title: '¡LUMEN se actualiza!',
            subtitle: 'Esto es lo nuevo que encontrarás hoy:',
            items: [
                '<strong>Corregido en la imagen del Santo del Día:</strong> en algunos dispositivos el texto se quedaba en la columna estrecha junto al retrato; ahora la biografía fluye junto al arco y se abre a todo ancho debajo de él, tal como el diseño, en historia, post vertical y cuadrado.'
            ]
        },
        'v93': {
            title: '¡LUMEN se actualiza!',
            subtitle: 'Esto es lo nuevo que encontrarás hoy:',
            items: [
                '<strong>Imagen del Santo del Día tal como el diseño:</strong> la biografía fluye natural y continua junto al retrato —sin espacios estirados entre palabras— y sigue a todo ancho debajo de él, sin saltos ni huecos.',
                '<strong>Nombre adaptativo y una sola imagen:</strong> el nombre del santo se adapta a su largo junto al arco y la biografía completa queda siempre en la primera imagen, también la más larga.'
            ]
        },
        'v92': {
            title: '¡LUMEN se actualiza!',
            subtitle: 'Esto es lo nuevo que encontrarás hoy:',
            items: [
                '<strong>Imágenes del Santo del Día sin espacios vacíos:</strong> la biografía ahora fluye continua junto al retrato y a todo ancho debajo, con el nombre del santo más grande y adaptado a su largo.',
                '<strong>Texto justificado en la imagen compartida:</strong> la historia se ve pareja y ordenada de principio a fin, sin huecos bajo el título.',
                '<strong>Siempre en una sola imagen:</strong> en historia, post vertical y post cuadrado, la biografía completa del santo —también la más larga— queda en la primera imagen, nunca en una portada sin texto.'
            ]
        },
        'v91': {
            title: '¡LUMEN se actualiza!',
            subtitle: 'Esto es lo nuevo que encontrarás hoy:',
            items: [
                '<strong>Solemnidades y fiestas del Señor con protagonismo propio:</strong> en el Inicio y en el Devocional verás la Solemnidad del Día o Fiesta del Día —Pascua, Pentecostés, Corpus Christi, Sagrado Corazón, Cristo Rey, los días de Semana Santa y más— con su imagen y su historia.',
                '<strong>El santo del día no desaparece:</strong> cuando manda una solemnidad o fiesta movible, el santo fijo del día queda debajo con el rótulo «Hoy también celebramos a:», con su biografía y su imagen compartible.',
                '<strong>Calendario del santoral renovado:</strong> los días de solemnidad y fiesta llevan su marca dorada y, al tocarlos, verás primero la celebración del día y debajo al santo conmemorado.',
                '<strong>Nuestra Señora de Coromoto el 11 de septiembre:</strong> la Patrona de Venezuela se celebra como solemnidad propia, con imagen y lecturas acordes a su día.',
                '<strong>Traslados litúrgicos contemplados:</strong> la Anunciación y San José se corren de fecha cuando caen en Semana Santa o en domingo, igual que en el calendario de la Iglesia.'
            ]
        },
        'v90': {
            title: '¡LUMEN se actualiza!',
            subtitle: 'Esto es lo nuevo que encontrarás hoy:',
            items: [
                '<strong>Imágenes del santoral revisadas a fondo:</strong> tras una segunda auditoría completa, decenas de días muestran ahora una imagen más fiel a la persona celebrada.',
                '<strong>Nombres del calendario ajustados:</strong> varias celebraciones actualizan su nombre junto con su imagen, como San Fidel de Sigmaringa, Santa Zita y San Pedro Celestino.',
                '<strong>San Pedro y San Pablo juntos:</strong> la fiesta del 29 de junio muestra ahora a ambos apóstoles, como corresponde a su celebración.'
            ]
        },
        'v89': {
            title: '¡LUMEN se actualiza!',
            subtitle: 'Esto es lo nuevo que encontrarás hoy:',
            items: [
                '<strong>Imágenes de santos corregidas:</strong> revisamos una por una las imágenes del Santo del Día y de los autores de Friendly Reminder, y donde no correspondían a la persona celebrada las reemplazamos por su retrato real o una ilustración devota propia.',
                '<strong>Cada santo con su rostro:</strong> Santa Lucía y decenas de celebraciones muestran ahora la imagen correcta de quien se está celebrando, sin banderas, mapas ni edificios en su lugar.',
                '<strong>Retratos mejor encuadrados:</strong> ajustamos el recorte de varias imágenes para que ningún rostro quede cortado al compartirlas como imagen.'
            ]
        },
        'v88': {
            title: '¡LUMEN se actualiza!',
            subtitle: 'Esto es lo nuevo que encontrarás hoy:',
            items: [
                '<strong>Imágenes compartibles renovadas:</strong> cada apartado estrena un diseño propio al compartir como imagen, con la identidad de LUMEN.',
                '<strong>El rostro en Friendly Reminder:</strong> la frase del día aparece ahora junto al retrato de la persona que la dijo, en un medallón dorado.',
                '<strong>Santo del Día con su imagen:</strong> cada santo se presenta con su retrato o ilustración devota en un arco lateral, y las biografías largas continúan en una segunda imagen sin recortar nada.',
                '<strong>Novena de Aguinaldos navideña:</strong> la imagen de cada día lleva ahora el pesebre de la Sagrada Familia en los colores propios del Adviento.',
                '<strong>Formación en velo papel:</strong> la primera imagen de cada tema muestra la ilustración del módulo bajo un velo suave, y las páginas siguientes continúan en papel limpio con todo el contenido completo.',
                '<strong>Alimento de Hoy en portada:</strong> el pasaje y su reflexión aparecen sobre fondo borgoña oscuro con la Biblia ilustrada, siempre completos.',
                '<strong>Sin texto cortado:</strong> cuando un contenido es largo, se reparte en varias imágenes con el aviso «Continúa en la siguiente imagen», para que nada se pierda al compartir.'
            ]
        },
        'v87': {
            title: '¡LUMEN se actualiza!',
            subtitle: 'Esto es lo nuevo que encontrarás hoy:',
            items: [
                '<strong>Evangelio del día renovado:</strong> lecturas completas de cada celebración, con selector cuando coinciden dos celebraciones y selector de fecha para consultar las lecturas de cualquier día.',
                '<strong>Meditación patrística:</strong> cada celebración incluye ahora su reflexión para orar el Evangelio a fondo.',
                '<strong>Comparte la Palabra:</strong> genera imágenes con las lecturas del día en distintos formatos para enviarlas a quien quieras.',
                '<strong>Nueva Novena de Aguinaldos:</strong> nueve días junto a María y José camino de Belén, con las oraciones y la reflexión de cada jornada.',
                '<strong>Recorrido paso a paso:</strong> reza un día a la vez y, dentro de cada día, avanza por la oración diaria, la meditación, los Gozos y la oración al Niño Jesús. La app retoma donde ibas.',
                '<strong>Felicitación y desbloqueo:</strong> al terminar cada día verás tu aviso de felicitación, y el selector de días abre el día siguiente solo cuando completas el anterior.',
                '<strong>Siempre a la mano:</strong> bajo el botón «Siguiente» fijos, en todos los pasos, la imagen del día y las lecturas de la Misa.',
                '<strong>El día correcto, también de noche:</strong> el Evangelio y la Novena usan la hora de Caracas, así que al caer la noche ya no saltan al día siguiente.',
                '<strong>Inicio directo:</strong> la app abre directamente en tu espacio de oración diaria, sin pantalla previa.',
                '<strong>Y cada actualización traerá su ventana:</strong> desde ahora, cuando LUMEN se actualice, este aviso de novedades te estará esperando.'
            ]
        }
    },
    _novedadesActuales: function() {
        return this._novedadesPorVersion[this.APP_VERSION] || null;
    },
    mostrarNovedades: function(opts) {
        opts = opts || {};
        if (document.querySelector('.novedades-overlay')) return;
        const data = this._novedadesActuales();
        const items = (data && data.items && data.items.length) ? data.items : ['Hemos mejorado tu experiencia de oración diaria.'];
        const overlay = document.createElement('div');
        overlay.className = 'novedades-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-label', 'Novedades de la actualización');
        overlay.innerHTML = `<div class="novedades-card">
            <button type="button" class="novedades-close" aria-label="Cerrar novedades">✖</button>
            <span class="novedades-eyebrow">✦ ¡Qué hay de nuevo! ✦</span>
            <h3>${this.escapeHTML(data && data.title ? data.title : '¡LUMEN se actualiza!')}</h3>
            <p class="novedades-sub">${this.escapeHTML(data && data.subtitle ? data.subtitle : 'Estos son los cambios de esta versión:')}</p>
            <ul class="novedades-list">${items.map((it) => '<li>' + it + '</li>').join('')}</ul>
            <div class="novedades-actions">
                <button type="button" class="btn btn-outline" data-nov="later">Ahora no</button>
                <button type="button" class="btn btn-primary" data-nov="go">${opts.desdeActualizacion ? 'Actualizar ahora' : '¡Genial!'}</button>
            </div>
        </div>`;
        document.body.appendChild(overlay);
        const cerrar = () => overlay.remove();
        const marcarVista = () => { try { localStorage.setItem('lumen_seen_app_version', this.APP_VERSION); } catch (e) {} };
        overlay.querySelector('.novedades-close').addEventListener('click', () => { if (opts.marcaVista) marcarVista(); cerrar(); });
        overlay.querySelector('[data-nov="later"]').addEventListener('click', () => { if (opts.marcaVista) marcarVista(); cerrar(); });
        overlay.addEventListener('click', (e) => { if (e.target === overlay) { if (opts.marcaVista) marcarVista(); cerrar(); } });
        overlay.querySelector('[data-nov="go"]').addEventListener('click', () => {
            if (opts.desdeActualizacion) {
                this.recargarActualizacion();
            } else {
                marcarVista();
                cerrar();
            }
        });
    },
    // Arranque: si la versión cambió respecto a la última vista (y no hay un
    // banner de actualización pendiente que la presente), se muestra una vez.
    // En instalaciones nuevas se marca vista en silencio (sin ventana).
    revisarNovedades: function() {
        if (!this._novedadesActuales()) return;
        let seen = null, pending = false;
        try {
            seen = localStorage.getItem('lumen_seen_app_version');
            pending = localStorage.getItem('lumen_update_pending') === '1';
        } catch (e) {}
        if (seen === this.APP_VERSION) return;
        if (seen) {
            if (!pending) this.mostrarNovedades({ marcaVista: true });
            return;
        }
        // Primera vez que este código corre en el dispositivo: si ya había
        // uso previo de la app (claves lumen_* de versiones anteriores o un
        // pendiente de actualización), es una actualización real: mostrarla.
        let usoPrevio = pending;
        if (!usoPrevio) {
            try {
                for (let i = 0; i < localStorage.length; i++) {
                    const k = localStorage.key(i);
                    if (k && k.indexOf('lumen') === 0 && k !== 'lumen_seen_app_version') { usoPrevio = true; break; }
                }
            } catch (e) {}
        }
        if (usoPrevio) {
            this.mostrarNovedades({ marcaVista: true });
        } else {
            try { localStorage.setItem('lumen_seen_app_version', this.APP_VERSION); } catch (e) {}
        }
    },
    firebaseMessages: {
        'auth/invalid-email': 'El correo no es válido. Revísalo e inténtalo de nuevo.',
        'auth/user-disabled': 'Tu cuenta fue desactivada. Contacta a un coordinador.',
        'auth/user-not-found': 'No encontramos una cuenta con ese correo. Verifícalo o regístrate.',
        'auth/wrong-password': 'La contraseña es incorrecta. Inténtalo de nuevo.',
        'auth/invalid-credential': 'El correo o la contraseña son incorrectos.',
        'auth/email-already-in-use': 'Ya existe una cuenta con este correo. Inicia sesión o usa otro.',
        'auth/weak-password': 'La contraseña es muy corta. Usa al menos 6 caracteres.',
        'auth/too-many-requests': 'Demasiados intentos. Espera un momento y vuelve a intentarlo.',
        'auth/network-request-failed': 'Problema de conexión. Revisa tu internet e inténtalo de nuevo.',
        'auth/requires-recent-login': 'Por seguridad, vuelve a iniciar sesión antes de continuar.',
        'auth/operation-not-allowed': 'Esta opción no está disponible por ahora.',
        'auth/account-exists-with-different-credential': 'Ya hay una cuenta con ese correo, pero con otro método de acceso.',
        'Invalid login credentials': 'El correo o la contraseña son incorrectos.',
        'Email not confirmed': 'Aún no confirmas tu correo. Revisa tu bandeja de entrada.',
        'User already registered': 'Ya existe una cuenta con este correo. Inicia sesión o usa otro.',
        'Password should be at least 6 characters': 'La contraseña es muy corta. Usa al menos 6 caracteres.',
        'Rate limit exceeded': 'Demasiados intentos. Espera un momento y vuelve a intentarlo.'
    },
    defaultError: 'Ocurrió un problema. Inténtalo de nuevo.',
    getErrorMessage: function(err) {
        const code = err && (err.code || err.name);
        if (err && err.message) console.error('[LUMEN]', err.code || '', err);
        if (code && this.firebaseMessages[code]) return this.firebaseMessages[code];
        if (err && err.message) {
            const key = Object.keys(this.firebaseMessages).find(k => err.message.includes(k));
            if (key) return this.firebaseMessages[key];
        }
        return this.defaultError;
    },
    hidePreloader: function() { document.getElementById('preloader').classList.add('hidden'); },
    
    // Aplica el tema en todos los puntos que dependen de él: clases del body y
    // del html (compatibilidad), data-theme, iconos, aria-pressed y barra del sistema.
    _applyTheme: function(isDark) {
        document.body.classList.toggle('dark-theme', !!isDark);
        document.documentElement.classList.toggle('dark-scheme', !!isDark);
        document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
        const sunIcon = document.getElementById('theme-icon-sun');
        const moonIcon = document.getElementById('theme-icon-moon');
        if (sunIcon) sunIcon.style.display = isDark ? 'none' : 'block';
        if (moonIcon) moonIcon.style.display = isDark ? 'block' : 'none';
        const toggle = document.getElementById('theme-toggle-btn');
        if (toggle) {
            toggle.setAttribute('aria-pressed', isDark ? 'true' : 'false');
            toggle.setAttribute('aria-label', isDark ? 'Activar tema claro' : 'Activar tema oscuro');
            toggle.setAttribute('title', isDark ? 'Tema claro' : 'Tema oscuro');
        }
        const meta = document.getElementById('theme-color-meta') || document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', isDark ? '#080D15' : '#F6F8FB');
    },
    toggleDarkMode: function() {
        try {
            const isDark = !document.body.classList.contains('dark-theme');
            this._applyTheme(isDark);
            localStorage.setItem('lumen-theme', isDark ? 'dark' : 'light');
        } catch(e) { console.error("Error toggling dark mode", e); }
    },
    initDarkMode: function() {
        try {
            const savedTheme = localStorage.getItem('lumen-theme');
            const prefersDark = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
            this._applyTheme(savedTheme ? savedTheme === 'dark' : prefersDark);
        } catch(e) { console.error("Error init dark mode", e); }
    },

    formatDate: function(dateStr) {
        if (!dateStr) return 'N/A';
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return dateStr;
        const day = String(d.getDate()).padStart(2, '0');
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const year = d.getFullYear();
        const hours = String(d.getHours()).padStart(2, '0');
        const mins = String(d.getMinutes()).padStart(2, '0');
        return `${day}/${month}/${year} ${hours}:${mins}`;
    },

    // --- NUEVAS FUNCIONES UX/UI ---

    // Modal de Confirmación Elegante
    showConfirm: function(message) {
        return new Promise((resolve) => {
            const modal = document.getElementById('confirm-modal');
            const msg = document.getElementById('confirm-message');
            if (!modal || !msg) { resolve(false); return; }
            msg.innerText = message;
            this.openModal('confirm-modal');
            let settled = false;
            const finish = (value) => {
                if (settled) return;
                settled = true;
                if (observer) observer.disconnect();
                this.closeModal('confirm-modal');
                resolve(value);
            };
            const acceptBtn = document.getElementById('confirm-accept-btn');
            const cancelBtn = document.getElementById('confirm-cancel-btn');
            const newAccept = acceptBtn.cloneNode(true);
            const newCancel = cancelBtn.cloneNode(true);
            acceptBtn.parentNode.replaceChild(newAccept, acceptBtn);
            cancelBtn.parentNode.replaceChild(newCancel, cancelBtn);
            newAccept.addEventListener('click', () => finish(true));
            newCancel.addEventListener('click', () => finish(false));
            const observer = new MutationObserver(() => {
                if (!modal.classList.contains('active')) finish(false);
            });
            observer.observe(modal, { attributes: true, attributeFilter: ['class'] });
        });
    },

    // Copiar al Portapapeles
    copyToClipboard: function(text) {
        navigator.clipboard.writeText(text).then(() => {
            this.showToast('¡Copiado al portapapeles!', 'success');
        }).catch(err => {
            this.showToast('Error al copiar', 'error');
        });
    },

    // Estado de Carga en Botones
    setLoading: function(btn, text) {
        btn.dataset.originalText = btn.innerHTML;
        btn.innerHTML = `${text}...`;
        btn.disabled = true;
        btn.style.opacity = '0.7';
    },
    resetLoading: function(btn) {
        if (btn.dataset.originalText) {
            btn.innerHTML = btn.dataset.originalText;
            btn.disabled = false;
            btn.style.opacity = '1';
        }
    },

    // Enmascaramiento de Inputs
    applyMasks: function() {
        const dateInput = document.getElementById('reg-birthdate');
        if (dateInput) {
            dateInput.addEventListener('input', function(e) {
                let v = e.target.value.replace(/\D/g, '').substring(0, 8);
                if (v.length > 4) v = v.substring(0,2) + '/' + v.substring(2,4) + '/' + v.substring(4);
                else if (v.length > 2) v = v.substring(0,2) + '/' + v.substring(2);
                e.target.value = v;
                const ageEl = document.getElementById('reg-age');
                if (v.length === 10 && ageEl) {
                    const age = LumenUI.ageFromBirthdate(v);
                    ageEl.value = age === '' ? '' : age;
                    LumenUI.toggleGuardianFields(v);
                }
            });
        }
        const phoneInputs = document.querySelectorAll('#reg-phone-user, #reg-phone, #reg-guardian-phone');
        phoneInputs.forEach(input => {
            input.addEventListener('input', function(e) {
                let v = e.target.value.replace(/\D/g, '').substring(0, 11);
                if (v.length > 4) v = v.substring(0,4) + '-' + v.substring(4,7) + '-' + v.substring(7);
                e.target.value = v;
            });
        });
    },

    // Actualizar Badge de Notificaciones
    updateNotifBadge: function() {
        const badge = document.getElementById('notif-badge');
        const drawerBadge = document.querySelector('.drawer-notif-badge');
        if (!LumenAuth.currentUser) return;
        
        const lastRead = parseInt(localStorage.getItem('lumen-last-read-notif') || 0);
        let unread = 0;
        if (LumenData.notifications) {
            LumenData.notifications.forEach(n => {
                if (n.timestamp > lastRead && (LumenAuth.isAdmin || n.for_admin === false)) unread++;
            });
        }
        const show = unread > 0;
        if (badge) { badge.style.display = show ? 'inline-block' : 'none'; badge.innerText = unread; }
        if (drawerBadge) { drawerBadge.style.display = show ? 'inline-block' : 'none'; drawerBadge.innerText = unread; }
    },

    updateGestionBadge: function() {
        const links = [document.querySelector('#admin-nav-link a[data-view="gestion"]'), document.getElementById('drawer-admin-link')].filter(Boolean);
        if (!links.length) return;
        let n = 0;
        if (typeof LumenAuth !== 'undefined' && LumenAuth.isAdmin && typeof LumenData !== 'undefined' && Array.isArray(LumenData.blogArticles)) {
            n = LumenData.blogArticles.filter(a => a.status === 'pending').length;
        }
        links.forEach(link => {
            let badge = link.querySelector('.gestion-pending-badge');
            if (!badge) {
                badge = document.createElement('span');
                badge.className = 'gestion-pending-badge';
                badge.style.cssText = 'display:none;margin-left:6px;min-width:18px;height:18px;padding:0 5px;border-radius:999px;background:var(--error,#d33);color:#fff;font-size:11px;font-weight:700;line-height:18px;text-align:center;vertical-align:middle;';
                link.appendChild(badge);
            }
            if (n > 0) { badge.style.display = 'inline-block'; badge.textContent = n; }
            else { badge.style.display = 'none'; badge.textContent = ''; }
        });
    },

    // Badge "Sin conexión": visible mientras se navega con datos cacheados.
    setOfflineBadge: function(show) {
        let el = document.getElementById('offline-badge');
        if (show && !el) {
            el = document.createElement('div');
            el.id = 'offline-badge';
            el.setAttribute('role', 'status');
            el.textContent = 'Sin conexión: los datos pueden estar desactualizados';
            document.body.appendChild(el);
        }
        if (el) {
            el.classList.toggle('show', !!show);
            if (!show) { try { window.setTimeout(function() { if (el && !el.classList.contains('show')) el.remove(); }, 500); } catch(e) {} }
        }
    },

    // --- FIN NUEVAS FUNCIONES ---

    openRegistration: function(eventId) {
        const evento = LumenData.eventos.find(e => e.id === eventId);
        if (!evento) return;
        if (!this.requireMember()) return;
        const user = LumenAuth.userProfile;
        const userAge = parseInt(user.edad);

        if (evento.requisitos_edad === 'mayor15' && userAge < 15) return this.showToast('Requisito: Mayores de 15 años.', 'error');
        if (evento.requisitos_edad === 'mayor18' && userAge < 18) return this.showToast('Requisito: Mayores de 18 años.', 'error');
        if (evento.requisitos_edad === 'rango_edad' && evento.requisito_min_edad && evento.requisito_max_edad) {
            if (userAge < parseInt(evento.requisito_min_edad) || userAge > parseInt(evento.requisito_max_edad)) {
                return this.showToast(`Requisito: Edad entre ${evento.requisito_min_edad} y ${evento.requisito_max_edad} años.`, 'error');
            }
        }
        if ((evento.requisitos_edad === 'nacido_antes' || evento.requisitos_edad === 'nacido_desde') && evento.requisito_fecha) {
            const parts = user.nacimiento.split('/');
            const birthDate = new Date(parts[2], parts[1] - 1, parts[0]);
            const limitDate = new Date(evento.requisito_fecha);
            if (evento.requisitos_edad === 'nacido_antes' && birthDate > limitDate) return this.showToast('Requisito: Nacidos antes de ' + evento.requisito_fecha, 'error');
            if (evento.requisitos_edad === 'nacido_desde' && birthDate < limitDate) return this.showToast('Requisito: Nacidos desde ' + evento.requisito_fecha, 'error');
        }

        const uid = LumenAuth.currentUser.id;
        supabase.from('inscripciones').select('*').eq('evento_id', eventId).eq('user_id', uid).maybeSingle().then(({ data }) => {
            if (data) { this.showToast('Ya estás inscrito.', 'error'); } 
            else {
                document.getElementById('modal-title').innerText = `Inscripción: ${evento.titulo}`;
                const form = document.getElementById('registration-form');
                form.setAttribute('data-event-id', eventId);
                document.getElementById('reg-name').value = user.nombre || '';
                document.getElementById('reg-phone').value = user.telefono || '';
                this.openModal('registration-modal');
            }
        });
    },
    toggleGuardianFields: function(birthdateValue) {
        const age = this.ageFromBirthdate(birthdateValue);
        const guardianDiv = document.getElementById('guardian-fields');
        if (!guardianDiv) return;
        const guardianName = document.getElementById('reg-guardian-name');
        const guardianPhone = document.getElementById('reg-guardian-phone');
        if (age && age < 18) {
            guardianDiv.style.display = 'block';
            guardianName.setAttribute('required', 'true');
            guardianPhone.setAttribute('required', 'true');
        } else {
            guardianDiv.style.display = 'none';
            guardianName.removeAttribute('required');
            guardianPhone.removeAttribute('required');
        }
    },
    toggleFase2Fields: function() {
        const wantSi = document.getElementById('juvemar-want-si');
        const next = document.getElementById('reg-next');
        const submit = document.getElementById('reg-submit');
        if (wantSi && wantSi.checked) {
            this.wantsJuvemar = true;
            if (next) next.textContent = 'Siguiente';
            if (submit) submit.style.display = 'none';
        } else {
            this.wantsJuvemar = false;
            if (next) next.textContent = 'Crear Cuenta';
            if (submit) submit.style.display = 'none';
        }
    },
    toggleJuvemarTime: function() {
        const pertenece = document.getElementById('juvemar-status-pertenece');
        const timeWrap = document.getElementById('juvemar-time-wrap');
        if (timeWrap) timeWrap.style.display = (pertenece && pertenece.checked) ? 'block' : 'none';
    },
    toggleKerigmaFields: function() {
        const samuel = document.getElementById('kerigma-samuel');
        const otra = document.getElementById('kerigma-otra');
        const ninguna = document.getElementById('kerigma-ninguna');
        const samuelWrap = document.getElementById('samuel-parroquia-wrap');
        const otraWrap = document.getElementById('kerigma-otra-wrap');
        const subInputs = document.getElementById('kerigma-sub-inputs');
        const anyChecked = samuel.checked || otra.checked;
        
        // Mutua exclusión: "Ninguna" vs las demás
        if (ninguna && ninguna.checked) {
            if (samuel) samuel.checked = false;
            if (otra) otra.checked = false;
            document.getElementById('kerigma-emaus').checked = false;
        } else if (anyChecked || document.getElementById('kerigma-emaus').checked) {
            if (ninguna) ninguna.checked = false;
        }
        
        if (subInputs) subInputs.style.display = anyChecked ? 'block' : 'none';
        if (samuelWrap) samuelWrap.style.display = samuel.checked ? 'block' : 'none';
        if (otraWrap) otraWrap.style.display = otra.checked ? 'block' : 'none';
    },
    toggleSamuelEdition: function(value) { const show = (value === true || value === 'si' || value === true); document.getElementById('samuel-edition-wrap').style.display = show ? 'block' : 'none'; },

    // --- Asistente de Registro (2 fases) ---
    regStep: 0,
    wantsJuvemar: false,
    ageFromBirthdate: function(value) {
        const m = String(value || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
        if (!m) return '';
        const dd = +m[1], mm = +m[2], yyyy = +m[3];
        if (mm < 1 || mm > 12 || dd < 1 || dd > new Date(yyyy, mm, 0).getDate()) return '';
        const today = new Date();
        const bd = new Date(yyyy, mm - 1, dd);
        if (bd > today) return '';
        let age = today.getFullYear() - yyyy;
        if (today.getMonth() + 1 < mm || (today.getMonth() + 1 === mm && today.getDate() < dd)) age--;
        return age;
    },
    registerNext: function() {
        const form = document.getElementById('register-form');
        if (!form) return;
        const steps = form.querySelectorAll('.reg-step');
        if (this.regStep >= steps.length - 1) return;

        if (this.regStep === 0) {
            if (!this.validateStep(0)) return;
            const wantSi = document.getElementById('juvemar-want-si');
            if (!wantSi || (!wantSi.checked && !document.getElementById('juvemar-want-no').checked)) {
                this.showToast('Selecciona si deseas formar parte de Juvemar.', 'error'); return;
            }
            this.wantsJuvemar = wantSi.checked;
            if (!this.wantsJuvemar) {
                this.submitRegister({ wantsJuvemar: false });
                return;
            }
            this.regStep = 1;
            this._renderRegister();
        } else if (this.regStep === 1) {
            if (!this.validateStep(1)) return;
            this.submitRegister({ wantsJuvemar: true });
        }
    },
    validateStep: function(stepIndex) {
        const form = document.getElementById('register-form');
        if (!form) return false;
        const step = form.querySelectorAll('.reg-step')[stepIndex];
        if (!step) return false;
        
        const inputs = step.querySelectorAll('input[required], select[required], textarea[required]');
        for (const input of inputs) {
            if (input.offsetParent === null) continue; // oculto, saltar
            if (!input.checkValidity()) {
                input.focus();
                this.showToast('Completa los campos obligatorios.', 'error');
                return false;
            }
        }
        // Validaciones extra por paso
        if (stepIndex === 0) {
            const wantSi = document.getElementById('juvemar-want-si');
            if (!wantSi || (!wantSi.checked && !document.getElementById('juvemar-want-no').checked)) {
                this.showToast('Selecciona si deseas formar parte de Juvemar.', 'error'); return false;
            }
        } else if (stepIndex === 1) {
            const sector = document.getElementById('reg-sector');
            if (!sector.value.trim()) { this.showToast('El sector es obligatorio.', 'error'); sector.focus(); return false; }
            const juvemarStatus = document.querySelector('input[name="juvemar-status"]:checked');
            if (!juvemarStatus) { this.showToast('Selecciona si eres nuevo o ya formas parte de Juvemar.', 'error'); return false; }
            if (juvemarStatus.value === 'Pertenece') {
                const timeText = document.getElementById('juvemar-time-text');
                if (!timeText.value) { this.showToast('Indica desde cuándo formas parte (Mes y Año).', 'error'); timeText.focus(); return false; }
            }
            const anySac = ['sac-bautismo', 'sac-comunion', 'sac-confirmacion', 'sac-ninguno'].some(id => { const el = document.getElementById(id); return el && el.checked; });
            if (!anySac) { this.showToast('Marca al menos un sacramento.', 'error'); return false; }
            const anyKerigma = document.querySelectorAll('#kerigma-grid input[name="kerigma"]:checked').length > 0;
            if (!anyKerigma) { this.showToast('Selecciona al menos una experiencia kerigmática.', 'error'); return false; }
            if (document.getElementById('kerigma-samuel').checked && document.getElementById('samuel-parroquia-si').checked) {
                const edition = document.getElementById('samuel-edition-text').value.trim();
                if (!edition) { this.showToast('Indica la edición de Samuel.', 'error'); return false; }
            }
            if (document.getElementById('kerigma-otra').checked) {
                const otra = document.getElementById('kerigma-otra-text').value.trim();
                if (!otra) { this.showToast('Especifica la otra experiencia.', 'error'); return false; }
            }
        }
        return true;
    },
    registerPrev: function() {
        if (this.regStep <= 0) return;
        this.regStep--;
        this._renderRegister();
    },
    submitRegister: function(extra) {
        const form = document.getElementById('register-form');
        if (!form) return;
        if (document.getElementById('reg-pass').value !== document.getElementById('reg-pass2').value) {
            this.showToast('Las contraseñas no coinciden.', 'error'); return;
        }
        // Validar datos básicos obligatorios antes de enviar
        const nombre = document.getElementById('reg-fullname').value.trim();
        const email = document.getElementById('reg-email').value.trim();
        const phone = document.getElementById('reg-phone-user').value.trim();
        const birthdate = document.getElementById('reg-birthdate').value.trim();
        if (!nombre) { this.showToast('El nombre es obligatorio.', 'error'); return; }
        if (!email) { this.showToast('El email es obligatorio.', 'error'); return; }
        if (!phone) { this.showToast('El teléfono es obligatorio.', 'error'); return; }
        if (!birthdate) { this.showToast('La fecha de nacimiento es obligatoria.', 'error'); return; }
        const emailCheck = this.emailCheck(email);
        if (emailCheck) { this.showToast(emailCheck.message, 'error'); return; }

        const legalOk = document.getElementById('reg-legal');
        if (!legalOk || !legalOk.checked) {
            this.showToast('Debes aceptar los Términos y la Política de Privacidad.', 'error');
            const wrap = document.getElementById('reg-legal-wrap');
            if (wrap) wrap.style.borderColor = 'var(--rojo, #e74c3c)';
            return;
        }

        const data = this.collectRegisterData();
        data.wantsJuvemar = !!extra.wantsJuvemar;
        LumenAuth.register(data);
    },
    collectRegisterData: function() {
        // Datos básicos (siempre requeridos - paso 1)
        const baseData = {
            nombre: document.getElementById('reg-fullname').value.trim(),
            birthdate: document.getElementById('reg-birthdate').value.trim(),
            age: this.ageFromBirthdate(document.getElementById('reg-birthdate').value),
            phone: document.getElementById('reg-phone-user').value.trim(),
            email: document.getElementById('reg-email').value.trim().toLowerCase(),
            password: document.getElementById('reg-pass').value,
        };

        // Si no quiere Juvemar, solo devolver datos básicos
        if (!this.wantsJuvemar) {
            return {
                ...baseData,
                sector: '',
                guardianName: '',
                guardianPhone: '',
                juvemarStatus: 'No',
                juvemarTime: '',
                sacramentos: [],
                kerigma: 'Ninguna',
                kerigmaOtra: '',
                samuelParroquia: '',
            };
        }

        // Datos Juvemar (paso 2 - solo si quiere ser parte)
        const juvemarStatus = document.querySelector('input[name="juvemar-status"]:checked');
        const kerigmaChecked = Array.from(document.querySelectorAll('#kerigma-grid input[name="kerigma"]:checked')).map(c => c.value);
        
        // Nueva lógica: Samuel parroquia solo si Samuel kerigma está seleccionado
        const samuelKerigmaChecked = document.getElementById('kerigma-samuel').checked;
        const samuelParroquiaSi = document.getElementById('samuel-parroquia-si');
        const samuelParroquia = samuelKerigmaChecked && samuelParroquiaSi && samuelParroquiaSi.checked
            ? `Sí (Edición: ${document.getElementById('samuel-edition-text').value || 'No especificada'})`
            : (samuelKerigmaChecked ? 'No' : '');

        return {
            ...baseData,
            sector: document.getElementById('reg-sector').value.trim() || '',
            guardianName: document.getElementById('reg-guardian-name').value.trim() || '',
            guardianPhone: document.getElementById('reg-guardian-phone').value.trim() || '',
            juvemarStatus: juvemarStatus ? juvemarStatus.value : 'Nuevo',
            juvemarTime: document.getElementById('juvemar-time-text').value || '',
            sacramentos: Array.from(document.querySelectorAll('input[name="sacramentos"]:checked')).map(c => c.value),
            kerigma: kerigmaChecked.join(', ') || 'Ninguna',
            kerigmaOtra: document.getElementById('kerigma-otra-text').value.trim() || '',
            samuelParroquia: samuelParroquia,
        };
    },
    _renderRegister: function() {
        const steps = document.querySelectorAll('#register-modal .reg-step');
        const items = document.querySelectorAll('#register-modal .reg-step-item');
        steps.forEach((s, i) => s.classList.toggle('active', i === this.regStep));
        items.forEach((it, i) => {
            it.classList.toggle('active', i === this.regStep);
            it.classList.toggle('done', i < this.regStep);
        });
        const prev = document.getElementById('reg-prev');
        const next = document.getElementById('reg-next');
        const submit = document.getElementById('reg-submit');
        const isLast = this.regStep === 1;
        if (prev) prev.style.display = this.regStep === 0 ? 'none' : 'inline-block';
        if (next) next.style.display = isLast ? 'none' : 'inline-block';
        if (submit) submit.style.display = isLast ? 'block' : 'none';
        const modal = document.querySelector('#register-modal .modal');
        if (modal) modal.scrollTop = 0;
    },
    _resetRegister: function() {
        this.toggleGuardianFields('');
        ['juvemar-time-wrap', 'samuel-parroquia-wrap', 'samuel-edition-wrap', 'kerigma-otra-wrap'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.style.display = 'none';
        });
        const subInputs = document.getElementById('kerigma-sub-inputs');
        if (subInputs) subInputs.style.display = 'none';
        const hintWrap = document.getElementById('pass-hint-wrap');
        if (hintWrap) { hintWrap.hidden = true; hintWrap.classList.remove('hint-error', 'hint-ok'); }
        this.regStep = 0;
        this.wantsJuvemar = false;
        const wantNo = document.getElementById('juvemar-want-no');
        const wantSi = document.getElementById('juvemar-want-si');
        if (wantNo) wantNo.checked = false;
        if (wantSi) wantSi.checked = false;
        // NO tocar display de steps; CSS .active lo maneja
        const stepperItem2 = document.querySelectorAll('#register-modal .reg-step-item')[1];
        if (stepperItem2) stepperItem2.style.display = 'none';
        this._renderRegister();
    },
    openJuvemarJoin: function() {
        if (!LumenAuth.currentUser) { LumenUI.openModal('register-modal'); return; }
        if (LumenAuth.isMember) { this.showToast('Ya eres miembro de Juvemar.', 'info'); return; }
        this.openModal('register-modal');
        const step0 = document.getElementById('reg-step-0');
        const step1 = document.getElementById('reg-step-1');
        if (step0) step0.style.display = 'none';
        if (step1) step1.style.display = 'block';
        const stepperItem1 = document.querySelectorAll('#register-modal .reg-step-item')[0];
        const stepperItem2 = document.querySelectorAll('#register-modal .reg-step-item')[1];
        if (stepperItem1) stepperItem1.classList.add('done');
        if (stepperItem2) stepperItem2.classList.add('active');
        this.regStep = 1;
        this.wantsJuvemar = true;
        const profile = LumenAuth.userProfile || {};
        const prefill = (id, val) => { const el = document.getElementById(id); if (el && val) { el.value = val; el.setAttribute('readonly', 'true'); el.style.opacity = '0.7'; } };
        prefill('reg-fullname', profile.nombre);
        prefill('reg-birthdate', profile.nacimiento);
        prefill('reg-phone-user', profile.telefono);
        prefill('reg-email', profile.email);
        document.getElementById('reg-pass').removeAttribute('readonly');
        document.getElementById('reg-pass2').removeAttribute('readonly');
        document.getElementById('reg-pass').style.opacity = '1';
        document.getElementById('reg-pass2').style.opacity = '1';
        document.getElementById('juvemar-want-si').checked = true;
        document.getElementById('juvemar-want-no').checked = false;
        const next = document.getElementById('reg-next');
        const submit = document.getElementById('reg-submit');
        if (next) next.style.display = 'none';
        if (submit) submit.style.display = 'block';
        const modal = document.querySelector('#register-modal .modal');
        if (modal) modal.scrollTop = 0;
    },
    _saveRegisterDraft: function() {
        const val = id => { const el = document.getElementById(id); return el ? el.value : ''; };
        const checked = id => { const el = document.getElementById(id); return !!(el && el.checked); };
        const radio = name => { const el = document.querySelector('#register-modal input[name="' + name + '"]:checked'); return el ? el.value : ''; };
        const d = {
            step: this.regStep,
            want: radio('juvemar-want') === 'si',
            fullname: val('reg-fullname'), birthdate: val('reg-birthdate'), phone: val('reg-phone-user'),
            email: val('reg-email'), pass: val('reg-pass'), pass2: val('reg-pass2'),
            legal: checked('reg-legal'),
            sector: val('reg-sector'), guardianName: val('reg-guardian-name'), guardianPhone: val('reg-guardian-phone'),
            juvemarStatus: radio('juvemar-status'), juvemarTime: val('juvemar-time-text'),
            sacramentos: Array.from(document.querySelectorAll('#register-modal input[name="sacramentos"]:checked')).map(c => c.value),
            kerigma: Array.from(document.querySelectorAll('#register-modal input[name="kerigma"]:checked')).map(c => c.value),
            samuelParroquia: radio('samuel-parroquia'), samuelEdition: val('samuel-edition-text'), kerigmaOtra: val('kerigma-otra-text')
        };
        try { sessionStorage.setItem('lumen-register-draft', JSON.stringify(d)); } catch (e) {}
    },
    restoreRegisterDraft: function() {
        if (LumenAuth && LumenAuth.currentUser) return;
        let d = null;
        try { d = JSON.parse(sessionStorage.getItem('lumen-register-draft') || 'null'); } catch (e) {}
        if (!d) return;
        this.openModal('register-modal');
        const set = (id, v) => { const el = document.getElementById(id); if (el && v !== undefined && v !== null) el.value = v; };
        const check = (id, on) => { const el = document.getElementById(id); if (el) el.checked = !!on; };
        set('reg-fullname', d.fullname); set('reg-birthdate', d.birthdate); set('reg-phone-user', d.phone);
        set('reg-email', d.email); set('reg-pass', d.pass); set('reg-pass2', d.pass2);
        set('reg-sector', d.sector); set('reg-guardian-name', d.guardianName); set('reg-guardian-phone', d.guardianPhone);
        set('juvemar-time-text', d.juvemarTime); set('samuel-edition-text', d.samuelEdition); set('kerigma-otra-text', d.kerigmaOtra);
        check('juvemar-want-si', !!d.want); check('juvemar-want-no', !d.want);
        check('juvemar-status-nuevo', d.juvemarStatus !== 'Pertenece'); check('juvemar-status-pertenece', d.juvemarStatus === 'Pertenece');
        const sacs = d.sacramentos || [];
        ['sac-bautismo', 'sac-comunion', 'sac-confirmacion', 'sac-ninguno'].forEach(id => check(id, sacs.includes(id)));
        const kers = d.kerigma || [];
        ['kerigma-samuel', 'kerigma-emaus', 'kerigma-otra', 'kerigma-ninguna'].forEach(id => check(id, kers.includes(id)));
        check('samuel-parroquia-si', d.samuelParroquia === 'si'); check('samuel-parroquia-no', d.samuelParroquia === 'no');
        check('reg-legal', !!d.legal);
        const birth = document.getElementById('reg-birthdate');
        if (birth) {
            const ageEl = document.getElementById('reg-age');
            const age = this.ageFromBirthdate(birth.value);
            if (ageEl && age !== '') ageEl.value = age;
        }
        this.regStep = d.want ? Math.max(0, Math.min(d.step || 0, 1)) : 0;
        this.toggleFase2Fields();
        this.toggleGuardianFields(birth ? birth.value : '');
        this.toggleJuvemarTime();
        this.toggleKerigmaFields();
        this.toggleSamuelEdition(d.samuelParroquia === 'si');
        this._renderRegister();
    },
    toggleForgotPassword: function(show) { document.getElementById('login-view').style.display = show ? 'none' : 'block'; document.getElementById('forgot-password-view').style.display = show ? 'block' : 'none'; },
    // Función para el Menú Lateral Móvil
    toggleDrawer: function() {
        const drawer = document.getElementById('side-drawer');
        if (!drawer) return;
        if (drawer.classList.contains('active')) this.closeDrawer();
        else this.openDrawer();
    },
    openDrawer: function() {
        const drawer = document.getElementById('side-drawer');
        const overlay = document.getElementById('drawer-overlay');
        if (!drawer) return;
        this._drawerReturnFocus = document.activeElement;
        drawer.classList.add('active');
        if (overlay) overlay.classList.add('active');
        drawer.setAttribute('aria-hidden', 'false');
        document.body.classList.add('drawer-open');
        const menuBtn = document.querySelector('.mobile-menu-btn');
        if (menuBtn) menuBtn.setAttribute('aria-expanded', 'true');
        window.setTimeout(() => {
            const first = drawer.querySelector('a[href], button:not([disabled]), summary');
            if (first) { try { first.focus({ preventScroll: true }); } catch (e) {} }
        }, 60);
    },
    closeDrawer: function(restoreFocus) {
        const drawer = document.getElementById('side-drawer');
        const overlay = document.getElementById('drawer-overlay');
        if (!drawer || !drawer.classList.contains('active')) return;
        drawer.classList.remove('active');
        if (overlay) overlay.classList.remove('active');
        drawer.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('drawer-open');
        const menuBtn = document.querySelector('.mobile-menu-btn');
        if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
        if (restoreFocus !== false && this._drawerReturnFocus && document.contains(this._drawerReturnFocus)) {
            try { this._drawerReturnFocus.focus({ preventScroll: true }); } catch (e) {}
        }
        this._drawerReturnFocus = null;
    },

    /* ---- Hoja de oración (bottom sheet) ---- */
    openPrayerSheet: function(trigger) {
        const sheet = document.getElementById('prayer-sheet');
        const overlay = document.getElementById('prayer-sheet-overlay');
        if (!sheet || sheet.classList.contains('active')) return;
        this._sheetReturnFocus = trigger || document.activeElement;
        this.closeDropdowns();
        this.closeDrawer(false);
        sheet.classList.add('active');
        sheet.setAttribute('aria-hidden', 'false');
        if (overlay) overlay.classList.add('active');
        document.body.classList.add('sheet-open');
        const prayBtn = document.querySelector('.bottom-nav-pray');
        if (prayBtn) prayBtn.setAttribute('aria-expanded', 'true');
        // El foco entra en la hoja, pero nunca antes de que termine de subir.
        window.setTimeout(() => {
            const first = sheet.querySelector('a[href], button:not([disabled])');
            if (first) { try { first.focus({ preventScroll: true }); } catch (e) {} }
        }, 80);
    },
    closePrayerSheet: function(restoreFocus) {
        const sheet = document.getElementById('prayer-sheet');
        const overlay = document.getElementById('prayer-sheet-overlay');
        if (!sheet || !sheet.classList.contains('active')) return;
        sheet.classList.remove('active');
        sheet.setAttribute('aria-hidden', 'true');
        if (overlay) overlay.classList.remove('active');
        document.body.classList.remove('sheet-open');
        const prayBtn = document.querySelector('.bottom-nav-pray');
        if (prayBtn) prayBtn.setAttribute('aria-expanded', 'false');
        if (restoreFocus !== false && this._sheetReturnFocus && document.contains(this._sheetReturnFocus)) {
            try { this._sheetReturnFocus.focus({ preventScroll: true }); } catch (e) {}
        }
        this._sheetReturnFocus = null;
    },
    togglePrayerSheet: function(trigger) {
        const sheet = document.getElementById('prayer-sheet');
        if (!sheet) return;
        if (sheet.classList.contains('active')) this.closePrayerSheet();
        else this.openPrayerSheet(trigger);
    },

    /* ---- Hoja de Comunidad (bottom sheet) ---- */
    openCommunitySheet: function(trigger) {
        const sheet = document.getElementById('community-sheet');
        const overlay = document.getElementById('community-sheet-overlay');
        if (!sheet || sheet.classList.contains('active')) return;
        this._communityReturnFocus = trigger || document.activeElement;
        this.closeDropdowns();
        this.closeDrawer(false);
        this.closePrayerSheet(false);
        sheet.classList.add('active');
        sheet.setAttribute('aria-hidden', 'false');
        if (overlay) overlay.classList.add('active');
        document.body.classList.add('sheet-open');
        const communityBtn = document.querySelector('.bottom-nav-item[data-nav="comunidad"]');
        if (communityBtn) communityBtn.setAttribute('aria-expanded', 'true');
        window.setTimeout(() => {
            const first = sheet.querySelector('a[href], button:not([disabled])');
            if (first) { try { first.focus({ preventScroll: true }); } catch (e) {} }
        }, 80);
    },
    closeCommunitySheet: function(restoreFocus) {
        const sheet = document.getElementById('community-sheet');
        const overlay = document.getElementById('community-sheet-overlay');
        if (!sheet || !sheet.classList.contains('active')) return;
        sheet.classList.remove('active');
        sheet.setAttribute('aria-hidden', 'true');
        if (overlay) overlay.classList.remove('active');
        document.body.classList.remove('sheet-open');
        const communityBtn = document.querySelector('.bottom-nav-item[data-nav="comunidad"]');
        if (communityBtn) communityBtn.setAttribute('aria-expanded', 'false');
        if (restoreFocus !== false && this._communityReturnFocus && document.contains(this._communityReturnFocus)) {
            try { this._communityReturnFocus.focus({ preventScroll: true }); } catch (e) {}
        }
        this._communityReturnFocus = null;
    },
    toggleCommunitySheet: function(trigger) {
        const sheet = document.getElementById('community-sheet');
        if (!sheet) return;
        if (sheet.classList.contains('active')) this.closeCommunitySheet();
        else this.openCommunitySheet(trigger);
    },
    openDrawerFromCommunitySheet: function() {
        this.closeCommunitySheet(false);
        this.openDrawer();
    },

    toggleDropdown: function(id, trigger) {
        const menu = document.getElementById(id);
        if (!menu) return;
        const willOpen = !menu.classList.contains('active');
        this.closeDropdowns();
        if (!willOpen) return;
        menu.classList.add('active');
        if (trigger) trigger.setAttribute('aria-expanded', 'true');
    },
    closeDropdowns: function() {
        document.querySelectorAll('.dropdown-content.active').forEach((menu) => menu.classList.remove('active'));
        document.querySelectorAll('.dropdown-trigger[aria-expanded="true"]').forEach((btn) => btn.setAttribute('aria-expanded', 'false'));
    },

    // --- Validación de email (anti-rebote) ---
    // Espejo de la blocklist de la BD (public.email_es_valida y trigger en
    // auth.users, migración 17). Bloquea dominios desechables y typos de
    // proveedores grandes ANTES de disparar un correo de confirmación/reset.
    EMAIL_DISPOSABLES: ['mailinator.com','yopmail.com','guerrillamail.com','guerrillamail.de','guerrillamail.net','sharklasers.com','temp-mail.org','tempmail.com','tempmail.net','10minutemail.com','dispostable.com','throwawaymail.com','maildrop.cc','getnada.com','trashmail.com','mailnesia.com','spam4.me','emailondeck.com','mailnox.com','mailsac.com','dropmail.me','fakemail.net','inboxbear.com','tempinbox.com','tokemails.com','emlpro.com','moakt.com','0-mail.com','spamgourmet.com','throwaway.email','mytemp.email'],
    EMAIL_TYPOS: {
        'gmail.con':'gmail.com','gmail.co':'gmail.com','gmail.cm':'gmail.com','gmail.comm':'gmail.com','gmail.cmo':'gmail.com','gmaill.com':'gmail.com','gmil.com':'gmail.com','gmial.com':'gmail.com','gamil.com':'gmail.com','gmali.com':'gmail.com','gmai.com':'gmail.com','gmaaail.com':'gmail.com',
        'hotmail.con':'hotmail.com','hotmail.co':'hotmail.com','hotmail.cm':'hotmail.com','hotmial.com':'hotmail.com','hotmali.com':'hotmail.com',
        'outlook.con':'outlook.com','outlook.co':'outlook.com','outlook.cm':'outlook.com','outllok.com':'outlook.com','otlook.com':'outlook.com','oulook.com':'outlook.com','outlok.com':'outlook.com','outlool.com':'outlook.com',
        'yahoo.con':'yahoo.com','yahoo.co':'yahoo.com','yahoo.cm':'yahoo.com','yaho.com':'yahoo.com','yahooo.com':'yahoo.com','yahho.com':'yahoo.com','yahoo.comm':'yahoo.com',
        'icloud.con':'icloud.com','icloud.co':'icloud.com','icloud.cm':'icloud.com','icolud.com':'icloud.com','ilcoud.com':'icloud.com','iclud.com':'icloud.com',
        'aol.con':'aol.com','aol.co':'aol.com','aol.cm':'aol.com',
        'protonmail.con':'protonmail.com','protonmail.co':'protonmail.com','protonmail.cm':'protonmail.com','proton.con':'proton.me',
        'zoho.con':'zoho.com','zoho.co':'zoho.com','gmx.con':'gmx.com','gmx.co':'gmx.com'
    },
    // Devuelve null si es válido, o {message, suggestion?} si no lo es.
    emailCheck: function(email) {
        const e = String(email || '').trim().toLowerCase();
        if (!e) return { message: 'El email es obligatorio.' };
        if (e.length > 254 || !/^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(e)) return { message: 'Email inválido: revisa el formato.' };
        const idx = e.lastIndexOf('@');
        const domain = idx >= 0 ? e.slice(idx + 1) : '';
        if (this.EMAIL_DISPOSABLES.indexOf(domain) !== -1) return { message: 'Ese dominio de correo temporal no está permitido.' };
        const fixed = this.EMAIL_TYPOS[domain];
        if (fixed) return { message: '¿Quisiste decir ' + fixed + '? Revisa tu correo para evitar rebotes.', suggestion: fixed };
        return null;
    },

};

document.addEventListener('click', (e) => { if (e.target.closest('.btn, .nav-link, .modal-close, .tab-btn, .checkbox-item, .admin-tab, .poll-option, .dropdown-trigger')) LumenUI.playSound(); });
function safeListener(id, type, handler) { const el = document.getElementById(id); if (el) el.addEventListener(type, handler); }

safeListener('registration-form', 'submit', function(e) {
    e.preventDefault();
    const eventId = this.getAttribute('data-event-id');
    const name = document.getElementById('reg-name').value;
    const phone = document.getElementById('reg-phone').value;
    const uid = LumenAuth.currentUser.id;
    const eventTitle = document.getElementById('modal-title').innerText.replace('Inscripción: ', '');
    const submitBtn = this.querySelector('button[type="submit"]');
    
    LumenUI.setLoading(submitBtn, 'Inscribiendo');

    supabase.from('inscripciones').insert({ evento_id: eventId, user_id: uid, nombre: name, telefono: phone, fecha: new Date().toISOString() })
      .then(({ error }) => {
          if (error) throw error;
          if (typeof LumenPush !== 'undefined' && LumenPush.enviarPush) {
              LumenPush.enviarPush({ mode: 'self', title: '¡Inscripción confirmada!', body: `Te has inscrito a "${eventTitle}". Recibirás un recordatorio antes de que comience.`, url: '/actividades' });
          }
          if (typeof LumenData !== 'undefined' && LumenData.loadMyInscripciones) LumenData.loadMyInscripciones(true);
          // El correo al equipo es best-effort: si falla, la inscripción ya quedó guardada.
          return fetch('https://formsubmit.co/ajax/juvemar08@gmail.com', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: JSON.stringify({ _subject: `Nueva Inscripción: ${eventTitle}`, name: name, phone: phone, message: `${name} se ha inscrito a "${eventTitle}". Tel: ${phone}` }) }).catch(() => null);
      })
      .then(() => { 
          LumenUI.closeModal('registration-modal'); 
          LumenUI.resetLoading(submitBtn);
          LumenUI.showToast(`¡Inscripción exitosa, ${name}!`, 'success'); 
      })
      .catch(err => { 
          LumenUI.resetLoading(submitBtn);
          LumenUI.showToast(LumenUI.getErrorMessage(err), 'error');
      });
});

safeListener('login-form', 'submit', function(e) { e.preventDefault(); LumenAuth.login(document.getElementById('login-email').value, document.getElementById('login-password').value); });
safeListener('forgot-form', 'submit', function(e) {
    e.preventDefault();
    const email = document.getElementById('forgot-email').value;
    const check = LumenUI.emailCheck(email);
    if (check) { LumenUI.showToast(check.message, 'error'); return; }
    LumenAuth.resetPassword(email);
});

safeListener('register-form', 'submit', function(e) {
    e.preventDefault();
    const form = document.getElementById('register-form');
    const steps = form.querySelectorAll('.reg-step');
    const cur = Array.prototype.findIndex.call(steps, s => s.classList.contains('active'));
    if (cur < 1) { LumenUI.registerNext(); return; }
    const data = LumenUI.collectRegisterData();
    data.wantsJuvemar = LumenUI.wantsJuvemar;
    if (data.password !== document.getElementById('reg-pass2').value) {
        LumenUI.showToast('Las contraseñas no coinciden. Revísalas.', 'error');
        return;
    }
    const legalOk = document.getElementById('reg-legal');
    if (!legalOk || !legalOk.checked) {
        LumenUI.showToast('Debes aceptar los Términos y la Política de Privacidad.', 'error');
        const wrap = document.getElementById('reg-legal-wrap');
        if (wrap) wrap.style.borderColor = 'var(--rojo, #e74c3c)';
        return;
    }
    // Usuario ya registrado que se une a Juvemar → actualizar perfil (no volver a crear cuenta)
    if (LumenAuth.currentUser) {
        LumenAuth.updateJuvemarProfile(data);
        return;
    }
    LumenAuth.register(data);
});

(function() {
    const regModal = document.getElementById('register-modal');
    if (!regModal) return;
    const save = function() { if (LumenUI._saveRegisterDraft) LumenUI._saveRegisterDraft(); };
    regModal.addEventListener('input', save);
    regModal.addEventListener('change', save);
})();

// Comentario en vivo de contraseñas del registro
function initRegisterPasswordHint() {
    const p1 = document.getElementById('reg-pass');
    const p2 = document.getElementById('reg-pass2');
    const wrap = document.getElementById('pass-hint-wrap');
    const hint = document.getElementById('pass-hint');
    if (!p1 || !p2 || !wrap || !hint) return;
    function update() {
        const a = p1.value, b = p2.value;
        if (b && a !== b) {
            wrap.hidden = false; wrap.classList.add('hint-error'); wrap.classList.remove('hint-ok');
            hint.textContent = 'Las contraseñas no coinciden.';
        } else if (a && a.length < 6) {
            wrap.hidden = false; wrap.classList.add('hint-error'); wrap.classList.remove('hint-ok');
            hint.textContent = 'La contraseña debe tener al menos 6 caracteres.';
        } else if (a && b) {
            wrap.hidden = false; wrap.classList.add('hint-ok'); wrap.classList.remove('hint-error');
            hint.textContent = 'Las contraseñas coinciden.';
        } else {
            wrap.hidden = true; wrap.classList.remove('hint-error', 'hint-ok');
        }
    }
    p1.addEventListener('input', update);
    p2.addEventListener('input', update);
}

// Cerrar modales/drawer/dropdowns con Escape y mantener el foco dentro
document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') {
        const open = document.querySelectorAll('.modal-overlay.active');
        if (open.length) { LumenUI.closeModal(open[open.length - 1].id); return; }
        const drawer = document.getElementById('side-drawer');
        if (drawer && drawer.classList.contains('active')) { LumenUI.closeDrawer(); return; }
        const communitySheet = document.getElementById('community-sheet');
        if (communitySheet && communitySheet.classList.contains('active')) { LumenUI.closeCommunitySheet(); return; }
        const sheet = document.getElementById('prayer-sheet');
        if (sheet && sheet.classList.contains('active')) { LumenUI.closePrayerSheet(); return; }
        if (document.body.classList.contains('prayer-focus')) { LumenUI.togglePrayerFocus(); return; }
        LumenUI.closeDropdowns();
    }
    if (e.key === 'Tab') {
        const modal = document.querySelector('.modal-overlay.active');
        const drawer = document.getElementById('side-drawer');
        const communitySheet = document.getElementById('community-sheet');
        const sheet = document.getElementById('prayer-sheet');
        const container = modal
            || (drawer && drawer.classList.contains('active') ? drawer : null)
            || (communitySheet && communitySheet.classList.contains('active') ? communitySheet : null)
            || (sheet && sheet.classList.contains('active') ? sheet : null);
        if (!container) return;
        const focusables = container.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select, textarea, summary, [tabindex]:not([tabindex="-1"])');
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && (document.activeElement === first || !container.contains(document.activeElement))) {
            e.preventDefault(); last.focus();
        } else if (!e.shiftKey && (document.activeElement === last || !container.contains(document.activeElement))) {
            e.preventDefault(); first.focus();
        }
    }
});
document.addEventListener('click', function(e) {
    if (!e.target.closest('.dropdown')) LumenUI.closeDropdowns();
    if (e.target && e.target.classList && e.target.classList.contains('modal-overlay') && e.target.id !== 'confirm-modal') {
        LumenUI.closeModal(e.target.id);
    }
});
LumenUI.regStep = 0;
initRegisterPasswordHint();

/* ============================================
   CONSENTIMIENTO DE COOKIES (RGPD/LSSI)
   - El banner solo aparece si aún no hay decisión.
   - 'all': funcionales + opcionales (push).
   - 'essential': solo lo necesario para que la app funcione.
   ============================================ */
const LumenCookieConsent = {
    KEY: 'lumen-cookie-consent',
    get() {
        try { return JSON.parse(localStorage.getItem(this.KEY)) || null; } catch (e) { return null; }
    },
    all() { const c = this.get(); return !!c && c.level === 'all'; },
    save(level) {
        try { localStorage.setItem(this.KEY, JSON.stringify({ level: level, ts: Date.now() })); } catch (e) {}
        this.hide();
        if (typeof LumenPush !== 'undefined' && LumenPush.aplicarEstadoUI) LumenPush.aplicarEstadoUI();
        if (typeof LumenInstall !== 'undefined' && LumenInstall.mostrarBanner) {
            setTimeout(() => { if (!LumenInstall.esStandalone()) LumenInstall.mostrarBanner(); }, 600);
        }
    },
    show() {
        const b = document.getElementById('cookie-consent-banner');
        if (b) b.style.display = 'block';
    },
    hide() {
        const b = document.getElementById('cookie-consent-banner');
        if (b) b.style.display = 'none';
    },
    togglePanel(open) {
        const p = document.getElementById('cookie-manage-panel');
        if (p) p.style.display = open ? 'flex' : 'none';
    },
    init() {
        if (this.get()) return;
        this.show();
        const acceptAll = document.getElementById('cookie-accept-all');
        const acceptEss = document.getElementById('cookie-accept-essential');
        const manage = document.getElementById('cookie-manage');
        const savePref = document.getElementById('cookie-save-pref');
        const cancelPref = document.getElementById('cookie-cancel-pref');
        const optPush = document.getElementById('cookie-opt-push');
        if (acceptAll) acceptAll.addEventListener('click', () => this.save('all'));
        if (acceptEss) acceptEss.addEventListener('click', () => this.save('essential'));
        if (manage) manage.addEventListener('click', () => this.togglePanel(true));
        if (cancelPref) cancelPref.addEventListener('click', () => this.togglePanel(false));
        if (savePref) savePref.addEventListener('click', () => this.save(optPush && optPush.checked ? 'all' : 'essential'));
    }
};
LumenCookieConsent.init();

// Aplicar máscaras cuando el modal de registro se abre
const registerObserver = new MutationObserver(() => { if (document.getElementById('register-modal').classList.contains('active')) LumenUI.applyMasks(); });
registerObserver.observe(document.getElementById('register-modal'), { attributes: true });

/* ============================================
   NÚCLEO INMERSIVO: lector, favoritos, liturgia, racha
   ============================================ */
Object.assign(LumenUI, {

    // ---- Preferencias de lectura (Aa) ----
    _lectorKey: 'lumen-reader',
    loadReader: function() {
        try { return JSON.parse(localStorage.getItem(this._lectorKey)) || this._lectorDefault(); }
        catch (e) { return this._lectorDefault(); }
    },
    _lectorDefault: function() { return { fontSize: 17, serif: true }; },
    saveReader: function(p) { localStorage.setItem(this._lectorKey, JSON.stringify(p)); },
    applyReaderPrefs: function() {
        const p = this.loadReader();
        const fuente = p.serif ? "'Crimson Text', Georgia, serif" : "'Poppins', system-ui, sans-serif";
        document.querySelectorAll('.reading-surface').forEach(function(el) {
            el.style.setProperty('--lector-tam', p.fontSize + 'px');
            el.style.setProperty('--lector-fuente', fuente);
        });
    },
    readerFontSize: function(delta) {
        const p = this.loadReader();
        p.fontSize = Math.max(15, Math.min(23, (p.fontSize || 17) + delta));
        this.saveReader(p);
        this.applyReaderPrefs();
    },
    toggleReaderFont: function() {
        const p = this.loadReader();
        p.serif = !p.serif;
        this.saveReader(p);
        this.applyReaderPrefs();
    },
    readerToolbarHTML: function() {
        return `<div class="reader-toolbar" role="group" aria-label="Ajustes de lectura">
            <span class="reader-name">Aa</span>
            <button class="reader-btn" onclick="LumenUI.readerFontSize(-1)" aria-label="Reducir texto">A−</button>
            <button class="reader-btn" onclick="LumenUI.readerFontSize(1)" aria-label="Aumentar texto">A+</button>
            <button class="reader-btn" onclick="LumenUI.toggleReaderFont()" aria-label="Cambiar tipografía">Serif</button>
        </div>`;
    },

    // ---- Favoritos ----
    _favKey: 'lumen-favorites',
    _favId: function(kind, id) { return kind + '::' + id; },
    isFavorite: function(kind, id) {
        try { return !!JSON.parse(localStorage.getItem(this._favKey))[this._favId(kind, id)]; }
        catch (e) { return false; }
    },
    toggleFavorite: function(kind, id, title, sub) {
        let store = {};
        try { store = JSON.parse(localStorage.getItem(this._favKey)) || {}; } catch (e) {}
        const key = this._favId(kind, id);
        if (store[key]) {
            delete store[key];
            this.showToast('Quitado de favoritos', 'error');
        } else {
            store[key] = { kind: kind, id: id, title: title || 'Sin título', sub: sub || '' };
            this.showToast('Añadido a favoritos', 'success');
        }
        localStorage.setItem(this._favKey, JSON.stringify(store));
        return !!store[key];
    },
    removeFavorite: function(key) {
        let store = {};
        try { store = JSON.parse(localStorage.getItem(this._favKey)) || {}; } catch (e) {}
        delete store[key];
        localStorage.setItem(this._favKey, JSON.stringify(store));
    },
    getFavorites: function() {
        try { return JSON.parse(localStorage.getItem(this._favKey)) || {}; } catch (e) { return {}; }
    },
    // Escapa contenido para incrustarlo seguro dentro de onclick="..." (heredan título/sub con comillas).
    _escJson: function(str) {
        return JSON.stringify(str === undefined ? '' : str).replace(/"/g, '&quot;');
    },
    favHeart: function(kind, id) {
        return `<button class="fav-btn ${this.isFavorite(kind, id) ? 'on' : ''}" onclick="LumenUI.toggleFavorite('${kind}','${id}','${String(kind).replace(/'/g, '')}')" aria-label="Favorito">♥</button>`;
    },

    // ---- Tiempo litúrgico ----
    _easter: function(year) {
        const a = year % 19, b = Math.floor(year / 100), c = year % 100,
            d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
            h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
            l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
        return new Date(year, Math.floor((h + l - 7 * m + 114) / 31) - 1, (h + l - 7 * m + 114) % 31 + 1);
    },
    liturgicalInfo: function(date) {
        date = date || new Date();
        const y = date.getFullYear();
        const ea = this._easter(y);
        const day = (new Date(y, 0, 1));
        const navidad = new Date(y, 11, 25);
        const adviento = new Date(y, 10, 27);
        const ash = new Date(ea.getFullYear(), ea.getMonth(), ea.getDate() - 46);
        const pent = new Date(ea.getFullYear(), ea.getMonth(), ea.getDate() + 49);
        const navFin = new Date(y, 0, 13);
        const t = date.getTime();
        let seasonId = 'ordinario', label = 'Tiempo Ordinario', cls = 'lit-verde', color = '#22c55e';
        if (t >= adviento.getTime() && t < navidad.getTime()) { seasonId = 'adviento'; label = 'Adviento'; cls = 'lit-morado'; color = '#8b5cf6'; }
        else if (t >= navidad.getTime() && t < navFin.getTime()) { seasonId = 'navidad'; label = 'Navidad'; cls = 'lit-blanco'; color = '#f8fafc'; }
        else if (t >= ash.getTime() && t < ea.getTime()) { seasonId = 'cuaresma'; label = 'Cuaresma'; cls = 'lit-morado'; color = '#8b5cf6'; }
        else if (t >= ea.getTime() && t < pent.getTime()) { seasonId = 'pascua'; label = 'Pascua'; cls = 'lit-blanco'; color = '#f8fafc'; }
        return { seasonId: seasonId, label: label, cls: cls, color: color };
    },
    liturgicalBadgeHTML: function() {
        const info = this.liturgicalInfo(new Date());
        return `<span class="liturgical-badge ${info.cls}" title="Tiempo litúrgico"><span class="lit-dot" style="background:${info.color}"></span>${info.label}</span>`;
    },

    // ---- Racha diaria ----
    // La fuente de verdad es public.streaks (servidor, hora de Venezuela).
    // localStorage se conserva como caché/fallback y para migrar la racha
    // que ya existía antes de la sincronización.
    _streakKey: 'lumen-streak',
    _streakUserPrefix: 'lumen-streak:',
    _streakSyncPromise: null,
    _streakSyncUid: null,
    _veDateKey: function(d) {
        d = d || new Date();
        try {
            const parts = new Intl.DateTimeFormat('en-CA', {
                timeZone: 'America/Caracas',
                year: 'numeric', month: '2-digit', day: '2-digit'
            }).formatToParts(d);
            const get = function(type) {
                for (let i = 0; i < parts.length; i++) {
                    if (parts[i].type === type) return parts[i].value;
                }
                return '';
            };
            return get('year') + '-' + get('month') + '-' + get('day');
        } catch (e) {
            return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        }
    },
    _dayKey: function(d) { return this._veDateKey(d); },
    _yesterdayKey: function(today) {
        // Venezuela no aplica horario de verano: UTC-4 todo el año.
        const base = (today || this._dayKey()) + 'T12:00:00-04:00';
        return this._veDateKey(new Date(Date.parse(base) - 86400000));
    },
    _streakUserId: function() {
        return (typeof LumenAuth !== 'undefined' && LumenAuth.currentUser) ? LumenAuth.currentUser.id : '';
    },
    _streakUserKey: function(uid) { return this._streakUserPrefix + uid; },
    _readStreakRaw: function(key) {
        try { return JSON.parse(localStorage.getItem(key)) || null; } catch (e) { return null; }
    },
    _writeStreakRaw: function(key, data) {
        try { localStorage.setItem(key, JSON.stringify(data)); } catch (e) {}
    },
    _readStreak: function() {
        const uid = this._streakUserId();
        if (uid) {
            const own = this._readStreakRaw(this._streakUserKey(uid));
            if (own) return own;
            const legacy = this._readStreakRaw(this._streakKey);
            if (legacy && (!legacy.uid || legacy.uid === uid)) {
                // La racha antigua (sin usuario) se adopta una sola vez para
                // que no se comparta con otra cuenta que use este dispositivo.
                if (!legacy.uid) {
                    legacy.uid = uid;
                    this._writeStreakRaw(this._streakKey, legacy);
                }
                return legacy;
            }
            return null;
        }
        const legacy = this._readStreakRaw(this._streakKey);
        return legacy && !legacy.uid ? legacy : null;
    },
    _writeStreak: function(data) {
        const uid = this._streakUserId();
        const payload = Object.assign({}, data, { uid: uid || null });
        this._writeStreakRaw(uid ? this._streakUserKey(uid) : this._streakKey, payload);
        this.refreshStreakChips();
        return payload;
    },
    _streakIsNewer: function(candidate, reference) {
        if (!candidate || !candidate.last || !candidate.days) return false;
        if (!reference || !reference.last) return true;
        return candidate.last > reference.last ||
            (candidate.last === reference.last && (Number(candidate.days) || 0) > (Number(reference.days) || 0));
    },
    _applyServerStreak: function(uid, server) {
        if (this._streakUserId() !== uid) return null;
        const current = this._readStreak();
        // Una respuesta atrasada nunca debe borrar una racha local más nueva
        // (por ejemplo, si el usuario completó mientras el sync estaba en vuelo).
        if (this._streakIsNewer(current, server)) return this._writeStreak(current);
        return this._writeStreak({ last: server.last, days: server.days, dirty: false });
    },
    _streakInfoFrom: function(s) {
        if (!s || !s.last || !s.days) return { days: 0, today: false, streakAlive: false, displayDays: 0 };
        const today = this._dayKey();
        const yesterday = this._yesterdayKey(today);
        const alive = (s.last === today || s.last === yesterday);
        return { days: s.days, today: (s.last === today), streakAlive: alive, displayDays: alive ? s.days : 0 };
    },
    streakInfo: function() {
        return this._streakInfoFrom(this._readStreak());
    },
    recordStreak: function() {
        const today = this._dayKey();
        const yesterday = this._yesterdayKey(today);
        const prev = this._readStreak();
        let days, newDay, needsSync;
        if (prev && prev.last === today) {
            days = Number(prev.days) || 1;
            newDay = false;
            needsSync = prev.dirty !== false;
        } else {
            days = (prev && prev.last === yesterday) ? (Number(prev.days) || 0) + 1 : 1;
            newDay = true;
            needsSync = true;
        }
        const local = this._writeStreak({ last: today, days: days, dirty: needsSync });
        if (needsSync) this._syncRecordStreak(local);
        return { days: days, newDay: newDay };
    },
    _syncRecordStreak: function(local) {
        if (!local || typeof supabase === 'undefined') return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
        const uid = this._streakUserId();
        if (!uid) return;
        try {
            supabase.rpc('record_streak', { p_last: local.last, p_days: local.days }).then(({ data, error }) => {
                if (error) { console.warn('[LUMEN] record_streak', error.message); return; }
                const row = Array.isArray(data) ? data[0] : data;
                if (!row || !row.days || !row.last_date) return;
                this._applyServerStreak(uid, { last: row.last_date, days: row.days });
            }).catch(function() {});
        } catch (e) {}
    },
    _syncLocalStreak: function(uid, local) {
        return supabase.rpc('sync_streak', { p_last: local.last, p_days: local.days }).then(({ data, error }) => {
            if (error) { console.warn('[LUMEN] sync_streak', error.message); return null; }
            const row = Array.isArray(data) ? data[0] : data;
            if (!row || !row.days || !row.last_date) return null;
            return this._applyServerStreak(uid, { last: row.last_date, days: row.days });
        }).catch(function() { return null; });
    },
    syncStreak: function() {
        const uid = this._streakUserId();
        if (!uid || typeof supabase === 'undefined') return Promise.resolve(null);
        if (this._streakSyncPromise && this._streakSyncUid === uid) return this._streakSyncPromise;
        this._streakSyncUid = uid;
        const today = this._dayKey();
        const yesterday = this._yesterdayKey(today);
        this._streakSyncPromise = supabase
            .from('streaks')
            .select('days,last_date')
            .eq('user_id', uid)
            .maybeSingle()
            .then(({ data, error }) => {
                if (error) { console.warn('[LUMEN] syncStreak', error.message); return null; }
                if (this._streakUserId() !== uid) return null;
                // Se relee la copia local al recibir la respuesta: pudo cambiar
                // mientras la consulta estaba en vuelo.
                const current = this._readStreak();
                if (data && data.days && data.last_date) {
                    const server = { last: data.last_date, days: Number(data.days) || 0 };
                    if (this._streakIsNewer(current, server)) {
                        return this._syncLocalStreak(uid, current);
                    }
                    return this._applyServerStreak(uid, server);
                }
                if (current && current.days && current.last && (current.last === today || current.last === yesterday)) {
                    return this._syncLocalStreak(uid, current);
                }
                return null;
            })
            .catch(function() { return null; })
            .finally(() => {
                if (this._streakSyncUid === uid) {
                    this._streakSyncPromise = null;
                    this._streakSyncUid = null;
                }
            });
        return this._streakSyncPromise;
    },
    refreshStreakChips: function() {
        if (typeof document === 'undefined') return;
        const chips = document.querySelectorAll('.streak-chip');
        if (!chips.length) return;
        const html = this.streakChipHTML();
        for (let i = 0; i < chips.length; i++) chips[i].outerHTML = html;
    },
    streakChipHTML: function() {
        const info = this.streakInfo();
        const days = info.displayDays || 0;
        if (!days) {
            return `<span class="streak-chip is-new" data-streak-days="0" title="Empieza tu racha hoy">${LumenIcons.racha} Empieza tu racha</span>`;
        }
        return `<span class="streak-chip" data-streak-days="${days}" title="Días seguidos en LUMEN">${LumenIcons.racha} ${days} día${days === 1 ? '' : 's'}</span>`;
    },

    // ---- Contenido reciente ----
    _recentKey: 'lumen-recent',
    setRecent: function(kind, id, title, parts, query) {
        if (!kind || !id) return;
        let list = [];
        try { list = JSON.parse(localStorage.getItem(this._recentKey)) || []; } catch (e) {}
        const key = kind + '::' + id;
        list = list.filter(function(it) { return (it.kind + '::' + it.id) !== key; });
        list.unshift({ kind: kind, id: id, title: title || '', parts: parts || [], query: query || null, at: Date.now() });
        list = list.slice(0, 8);
        try { localStorage.setItem(this._recentKey, JSON.stringify(list)); } catch (e) {}
    },
    getRecent: function(limit) {
        let list = [];
        try { list = JSON.parse(localStorage.getItem(this._recentKey)) || []; } catch (e) {}
        return typeof limit === 'number' ? list.slice(0, limit) : list;
    },
    recentHTML: function(limit) {
        const list = this.getRecent(limit || 4);
        if (!list.length) return '';
        const cards = list.map(function(it) {
            const href = (typeof LumenRouter !== 'undefined') ? LumenRouter.hrefFor(it.parts, it.query) : '#/' + (it.parts || []).join('/');
            return `<a class="recent-chip" href="${this.escapeHTML(href)}" data-recent-kind="${this.escapeHTML(it.kind)}">
                <span class="recent-dot"></span>
                <span class="recent-title">${this.escapeHTML(it.title || 'Contenido')}</span>
                <span class="recent-arrow">→</span>
            </a>`;
        }, this).join('');
        return `<div class="recent-strip" aria-label="Contenido reciente"><span class="recent-label">Sigue donde lo dejaste</span><div class="recent-list">${cards}</div></div>`;
    },

    // ---- Modo oración (foco) ----
    togglePrayerFocus: function(btn) {
        const on = document.body.classList.toggle('prayer-focus');
        const target = btn || document.getElementById('rosario-focus-btn') || document.getElementById('plan-focus-btn');
        if (target) {
            target.setAttribute('aria-pressed', on ? 'true' : 'false');
            target.setAttribute('aria-label', on ? 'Salir del modo oración' : 'Activar modo oración');
        }
        if (on) {
            try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
        }
    },

    // ---- Texto expandible en tarjetas ----
    _expandSeq: 0,
    expandableHTML: function(preview, more, opts) {
        opts = opts || {};
        const id = 'expand-' + (++this._expandSeq);
        if (!more) return `<p class="expandable-preview">${this.escapeHTML(preview || '')}</p>`;
        return `<div class="expandable-copy">
            <p class="expandable-preview">${this.escapeHTML(preview || '')}</p>
            <p class="expandable-more" id="${id}" hidden>${this.escapeHTML(more)}</p>
            <button type="button" class="expand-toggle" aria-expanded="false" aria-controls="${id}" onclick="LumenUI.toggleExpandable('${id}', this)">${this.escapeHTML(opts.moreLabel || 'Leer más')}</button>
        </div>`;
    },
    toggleExpandable: function(id, btn) {
        const el = document.getElementById(id);
        if (!el) return;
        const open = el.hidden;
        el.hidden = !open;
        if (btn) {
            btn.setAttribute('aria-expanded', open ? 'true' : 'false');
            btn.textContent = open ? 'Leer menos' : 'Leer más';
        }
    },

    // ---- Celebración de logro ----
    celebrate: function(title, msg) {
        const card = document.createElement('div');
        card.className = 'celebrate-overlay';
        card.innerHTML = `<div class="celebrate-card"><div class="sparkle sparkle-1">✦</div><div class="sparkle sparkle-2">✦</div><div class="sparkle sparkle-3">✦</div><div class="sparkle sparkle-4">✦</div><h3>${this.escapeHTML(title)}</h3><p>${this.escapeHTML(msg || '')}</p><button class="btn btn-primary" onclick="this.closest('.celebrate-overlay').remove()">¡Amén!</button></div>`;
        document.body.appendChild(card);
    },

    // ---- Descarga PNG / impresión ----
    exportPng: function(el, name) {
        const render = () => html2canvas(el, { backgroundColor: '#ffffff', scale: 2 }).then(function(canvas) {
            const a = document.createElement('a');
            a.download = name || 'imagen.png';
            a.href = canvas.toDataURL('image/png');
            a.click();
        });
        if (window.html2canvas) render();
        else this.ensureHtml2Canvas().then(render).catch(function() { window.print(); });
    },

    // ---- Carga perezosa de scripts y estilos (Cropper, html2canvas, xlsx…) ----
    _scripts: {},
    _styles: {},
    loadScript: function(src) {
        if (this._scripts[src]) return this._scripts[src];
        this._scripts[src] = new Promise((resolve, reject) => {
            if (document.querySelector('script[src="' + src + '"]')) return resolve();
            const s = document.createElement('script');
            s.src = src;
            s.async = true;
            s.onload = () => resolve();
            s.onerror = () => { delete this._scripts[src]; reject(new Error('No se pudo cargar: ' + src)); };
            document.head.appendChild(s);
        });
        return this._scripts[src];
    },
    loadStyle: function(href) {
        if (this._styles[href]) return this._styles[href];
        this._styles[href] = new Promise((resolve, reject) => {
            const existing = document.querySelector('link[data-lumen-css="' + href + '"]');
            if (existing) return resolve();
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = href;
            link.setAttribute('data-lumen-css', href);
            link.onload = () => resolve();
            link.onerror = () => { delete this._styles[href]; reject(new Error('No se pudo cargar: ' + href)); };
            document.head.appendChild(link);
        });
        return this._styles[href];
    },
    ensureCropper: function() {
        return Promise.all([
            this.loadStyle('https://cdnjs.cloudflare.com/ajax/libs/cropperjs/1.5.13/cropper.min.css'),
            this.loadScript('https://cdnjs.cloudflare.com/ajax/libs/cropperjs/1.5.13/cropper.min.js')
        ]);
    },
    ensureHtml2Canvas: function() {
        return this.loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
    }
});

LumenUI.applyReaderPrefs();