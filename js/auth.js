const LumenAuth = {
    isAdmin: false, currentUser: null, userProfile: null, ready: false, _unsub: null,
    _pendingTimer: null, _pendingUser: null, _visHandler: null,
    get isMember() {
        return this.userProfile && this.userProfile.status === 'approved' && ['miembro', 'admin'].includes(this.userProfile.role);
    },
    get isCoordinator() {
        return this.isAdmin;
    },
    init: function() {
        this.updateUI();
        supabase.auth.onAuthStateChange((event, session) => {
            const user = session?.user || null;
            if (user) {
                this.currentUser = user;
                this.loadProfile(user);
            } else {
                this.currentUser = null; this.userProfile = null; this.isAdmin = false;
                this.ready = true;
                this._watchPending(null);
                if (typeof LumenData !== 'undefined') {
                    LumenData.users = null;
                    LumenData.notifications = [];
                    LumenData.recursos = {};
                    LumenData.myInscripciones = [];
                    LumenData._fp.notificaciones = null;
                    LumenData._fp.recursos = null;
                    LumenData._fp.profiles = null;
                    LumenData._fp.inscripciones = null;
                    LumenData._inscripcionesPromise = null;
                    if (typeof LumenStore !== 'undefined' && LumenStore.cachedDel) LumenStore.cachedDel('inscripciones');
                }
                this.updateUI();
                // Sin sesión, una ruta profunda a una vista de comunidad/
                // gestión (o lo que quedó abierto tras cerrar sesión) vuelve
                // al inicio devocional: el guard del router hace el resto.
                const guardBlocked = typeof LumenRouter !== 'undefined' && LumenRouter._guardCurrent ? LumenRouter._guardCurrent() : false;
                if (event !== 'INITIAL_SESSION' && !guardBlocked) {
                    LumenRouter.navigateTo(LumenRouter.currentView);
                }
                if (typeof LumenUI !== 'undefined' && LumenUI.restoreRegisterDraft) LumenUI.restoreRegisterDraft();
            }
        });
    },
    loadProfile: function(user, opts) {
        const silent = opts && opts.silent;
        return supabase
            .from('profiles')
            .select('*')
            .eq('id', user.id)
            .maybeSingle()
            .then(({ data, error }) => {
                if (!this.currentUser || this.currentUser.id !== user.id) return;
                if (error) { console.error('[LUMEN] getProfile', error); throw error; }
                const profile = data;
                this.userProfile = profile || null;
                this.ready = true;
                this.isAdmin = !!(profile && profile.role === 'admin' && profile.status === 'approved');
                this.updateUI();
                if (profile && typeof LumenUI !== 'undefined' && LumenUI.syncStreak) LumenUI.syncStreak();
                if (this.isAdmin && typeof LumenData !== 'undefined' && LumenData.loadUsers) LumenData.loadUsers();
                if (this.isAdmin && typeof LumenData !== 'undefined' && LumenData.loadBlogAdmin) LumenData.loadBlogAdmin();
                if (this.isMember && typeof LumenData !== 'undefined' && LumenData.loadNotifications) LumenData.loadNotifications();
                if (typeof LumenData !== 'undefined' && LumenData.subscribe) LumenData.subscribe();
                if (this.isMember && typeof LumenData !== 'undefined' && LumenData.loadMyInscripciones) LumenData.loadMyInscripciones();
                if (profile && profile.status === 'pending') {
                    if (!silent && typeof LumenUI !== 'undefined' && LumenUI.showToast) {
                        LumenUI.showToast('Tu cuenta está en espera de aprobación. Se desbloqueará automáticamente al aprobarse.', 'info');
                    }
                    this._watchPending(user);
                } else {
                    this._watchPending(null);
                }
                LumenRouter.navigateTo(LumenRouter.currentView);
            })
            .catch(err => {
                if (!this.currentUser || this.currentUser.id !== user.id) return;
                console.error('[LUMEN] loadProfile falló; el guard de roles se resuelve como no-miembro', err);
                this.ready = true;
                this.userProfile = null;
                this.isAdmin = false;
                this.updateUI();
                this._watchPending(null);
                LumenRouter.navigateTo(LumenRouter.currentView);
            });
    },
    // Vigila el estado de una cuenta pendiente: cuando el coordinador la
    // aprueba se recarga el perfil y los modos de miembro se desbloquean
    // en la MISMA sesión, sin que el usuario deba volver a iniciar sesión.
    _watchPending: function(user) {
        if (this._pendingTimer) { clearInterval(this._pendingTimer); this._pendingTimer = null; }
        this._pendingUser = user || null;
        if (this._visHandler) {
            document.removeEventListener('visibilitychange', this._visHandler);
            window.removeEventListener('focus', this._visHandler);
            this._visHandler = null;
        }
        if (!user) return;
        this._visHandler = () => { if (document.visibilityState === 'visible') this._refreshPending(); };
        document.addEventListener('visibilitychange', this._visHandler);
        window.addEventListener('focus', this._visHandler);
        this._pendingTimer = setInterval(() => this._refreshPending(), 30000);
    },
    _refreshPending: function() {
        if (!this._pendingUser || !this.currentUser) { this._watchPending(null); return; }
        supabase.from('profiles').select('id, role, status').eq('id', this._pendingUser.id).maybeSingle()
            .then(({ data }) => {
                if (!data || data.status !== 'approved') return;
                this._watchPending(null);
                if (typeof LumenUI !== 'undefined' && LumenUI.showToast) LumenUI.showToast('¡Tu cuenta fue aprobada! Ya eres miembro de Juvemar.', 'success');
                this.loadProfile(this.currentUser, { silent: true });
            })
            .catch(() => {});
    },
    updateUI: function() {
        // Dos capas: lo devocional es público y no se toca; la vida interna
        // de la comunidad (menús "Comunidad", actividades, avisos, recursos…)
        // solo se muestra a miembros, y Gestión solo a coordinadores. Los
        // elementos se etiquetan en el HTML con data-access="member|user|admin|anon"
        // y aquí se alterna la clase access-hidden (display:none !important).
        const isMember = !!this.isMember;
        const isUser = !!this.currentUser;
        const isAdmin = !!this.isAdmin;
        const setAccess = function(level, allowed) {
            document.querySelectorAll('[data-access="' + level + '"]').forEach(function(el) {
                el.classList.toggle('access-hidden', !allowed);
                // Limpia el display inline heredado (style="display:none") de
                // enlaces antiguos para que la clase mande al mostrarlos.
                if (allowed) el.style.display = '';
            });
        };
        setAccess('member', isMember);
        setAccess('user', isUser);
        setAccess('admin', isAdmin);
        setAccess('anon', !isUser);
        document.body.classList.toggle('is-anon', !isUser);
        document.body.classList.toggle('is-user', isUser);
        document.body.classList.toggle('is-member', isMember);
        document.body.classList.toggle('is-admin', isAdmin);
        if (typeof LumenUI !== 'undefined' && LumenUI.updateGestionBadge) LumenUI.updateGestionBadge();
    },
    login: function(email, password) {
        return supabase.auth.signInWithPassword({ email, password })
            .then(({ error }) => {
                if (error) throw error;
                LumenUI.closeModal('login-modal');
                LumenUI.showToast('Sesión iniciada', 'success');
            })
            .catch(err => LumenUI.showToast(LumenUI.getErrorMessage(err), 'error'));
    },
    resetPassword: function(email) {
        const check = (typeof LumenUI !== 'undefined' && LumenUI.emailCheck) ? LumenUI.emailCheck(email) : null;
        if (check) { LumenUI.showToast(check.message, 'error'); return; }
        return supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin })
            .then(() => { LumenUI.showToast('Enlace enviado.', 'success'); LumenUI.toggleForgotPassword(false); })
            .catch(err => LumenUI.showToast(LumenUI.getErrorMessage(err), 'error'));
    },
    register: function(data) {
        const wantsJuvemar = !!data.wantsJuvemar;

        // Validar datos básicos críticos ANTES de signUp (evita usuarios huérfanos sin perfil)
        const nombre = String(data.nombre || '').trim();
        const email = String(data.email || '').trim().toLowerCase();
        const phone = String(data.phone || '').trim();
        const birthdate = String(data.birthdate || '').trim();
        const password = data.password || '';
        if (!nombre) { this._regError('El nombre es obligatorio.'); return; }
        if (!email) { this._regError('El email es obligatorio.'); return; }
        if (!phone) { this._regError('El teléfono es obligatorio.'); return; }
        if (!birthdate) { this._regError('La fecha de nacimiento es obligatoria.'); return; }
        const emailCheck = (typeof LumenUI !== 'undefined' && LumenUI.emailCheck) ? LumenUI.emailCheck(email) : null;
        if (emailCheck) { this._regError(emailCheck.message); return; }
        if (password.length < 6) { this._regError('La contraseña debe tener al menos 6 caracteres.'); return; }

        const juvemarStatus = wantsJuvemar ? (data.juvemarStatus || 'Nuevo') : 'No';
        const ageNum = parseInt(data.age, 10);

        // Datos guardados en el INSERT inicial. role/status siempren global/approved:
        // la BD (guard guard_profiles_privileges) SOLO admite role='global' + status='approved'
        // en el alta de perfil. Juvemar pasa luego a miembro/pending mediante UPDATE.
        const userData = {
            nombre: nombre, edad: Number.isFinite(ageNum) ? ageNum : null, nacimiento: birthdate,
            direccion: data.sector || '', telefono: phone,
            juvemar_status: juvemarStatus, juvemar_tiempo: data.juvemarTime || '', sacramentos: data.sacramentos || [],
            kerigma: data.kerigma || '', kerigma_otra: data.kerigmaOtra || '', samuel_parroquia: data.samuelParroquia || '',
            email: email, role: 'global', status: 'approved',
            acepta_terminos: true, acepta_terminos_ts: new Date().toISOString()
        };
        if (ageNum && ageNum < 18) { userData.representante_nombre = data.guardianName || ''; userData.representante_telefono = data.guardianPhone || ''; }

        console.log('[LUMEN] Register | userData:', userData);

        return supabase.auth.signUp({ email, password })
            .then(({ data: authData, error }) => {
                if (error) throw error;
                const uid = authData.user && authData.user.id;
                if (!uid) throw new Error('No se obtuvo UID del usuario');

                console.log('[LUMEN] Upserting profile data:', { ...userData, id: uid });

                return supabase.from('profiles').upsert({ ...userData, id: uid }, { onConflict: 'id' })
                    .then((result) => {
                        if (result.error) {
                            console.error('[LUMEN] Upsert error:', result.error);
                            throw new Error(`Error guardando perfil: ${result.error.message}`);
                        }
                        console.log('[LUMEN] Upsert successful:', result);
                        return { data: authData, uid };
                    });
            })
            .then(({ data: authData, uid }) => {
                // Si quiere ser de Juvemar: 2º paso UPDATE a miembro/pending (permitido por el guard)
                if (wantsJuvemar) {
                    const memberData = {
                        juvemar_status: juvemarStatus,
                        juvemar_tiempo: data.juvemarTime || '',
                        sacramentos: data.sacramentos || [],
                        kerigma: data.kerigma || '',
                        kerigma_otra: data.kerigmaOtra || '',
                        samuel_parroquia: data.samuelParroquia || '',
                        direccion: data.sector || '',
                        role: 'miembro',
                        status: 'pending'
                    };
                    if (ageNum && ageNum < 18) { memberData.representante_nombre = data.guardianName || ''; memberData.representante_telefono = data.guardianPhone || ''; }
                    console.log('[LUMEN] Update perfil Juvemar:', memberData);
                    return supabase.from('profiles').update(memberData).eq('id', uid)
                        .then((result) => {
                            if (result.error) {
                                console.error('[LUMEN] Update Juvemar error:', result.error);
                                throw new Error(`Error actualizando perfil Juvemar: ${result.error.message}`);
                            }
                            console.log('[LUMEN] Perfil Juvemar actualizado:', result);
                            LumenData.saveNotification(`Nuevo registro Juvemar: ${nombre} requiere aprobación.`, false);
                            LumenUI.showToast("Registro exitoso. Tu sesión queda activa; la aprobación desbloqueará tus funciones de miembro.", 'success');
                        })
                        .then(() => {
                            fetch('https://formsubmit.co/ajax/juvemar08@gmail.com', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: JSON.stringify({ _subject: `Nuevo Registro Juvemar: ${nombre}`, email, message: `${nombre} requiere aprobación.` }) }).catch(err => console.error(err));
                            LumenUI.closeModal('register-modal');
                            this.loadProfile(authData.user, { silent: true });
                        });
                } else {
                    LumenUI.showToast("¡Bienvenido a LUMEN! Ya puedes explorar la plataforma.", 'success');
                    LumenUI.closeModal('register-modal');
                    this.loadProfile(authData.user, { silent: true });
                }
            })
            .catch(err => {
                console.error('[LUMEN] Register error:', err);
                LumenUI.showToast(LumenUI.getErrorMessage(err), 'error');
            });
    },
    _regError: function(msg) {
        console.error('[LUMEN] Register validation:', msg);
        LumenUI.showToast(msg, 'error');
    },
    updateJuvemarProfile: function(juvemarData) {
        if (!this.currentUser) return Promise.reject(new Error('No hay usuario logeado'));
        const uid = this.currentUser.id;
        const wantsJuvemar = !!juvemarData.wantsJuvemar;
        const juvemarStatus = wantsJuvemar ? (juvemarData.juvemarStatus || 'Nuevo') : 'No';
        const role = wantsJuvemar ? 'miembro' : 'global';
        const status = wantsJuvemar ? 'pending' : 'approved';

        const updateData = {
            juvemar_status: juvemarStatus,
            juvemar_tiempo: juvemarData.juvemarTime || '',
            sacramentos: juvemarData.sacramentos || [],
            kerigma: juvemarData.kerigma,
            kerigma_otra: juvemarData.kerigmaOtra || '',
            samuel_parroquia: juvemarData.samuelParroquia || '',
            direccion: juvemarData.sector || '',
            role: role,
            status: status,
            acepta_terminos: true,
            acepta_terminos_ts: new Date().toISOString()
        };
        if (juvemarData.age && parseInt(juvemarData.age) < 18) {
            updateData.representante_nombre = juvemarData.guardianName;
            updateData.representante_telefono = juvemarData.guardianPhone;
        }

        return supabase.from('profiles').update(updateData).eq('id', uid)
            .then(({ error }) => {
                if (error) throw error;
                return this.loadProfile(this.currentUser, { silent: true });
            })
            .then(() => {
                LumenUI.showToast("Solicitud enviada. Tus funciones de miembro se activarán al ser aprobado.", 'success');
                LumenUI.closeModal('register-modal');
            })
            .catch(err => LumenUI.showToast(LumenUI.getErrorMessage(err), 'error'));
    },
    logout: async function() {
        // Logout push: al cerrar sesión se elimina la suscripción de ESTE
        // dispositivo para que no reciba más avisos (otras siguen activas).
        try {
            if (this.currentUser && navigator.serviceWorker) {
                const reg = await navigator.serviceWorker.getRegistration().catch(() => null);
                if (reg && reg.pushManager) {
                    const sub = await reg.pushManager.getSubscription().catch(() => null);
                    if (sub && sub.endpoint) {
                        await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint).catch(() => {});
                    }
                }
            }
        } catch (e) { console.error('[LUMEN] logout push', e); }
        return supabase.auth.signOut().then(() => LumenUI.showToast('Sesión cerrada', 'success'));
    },
    deleteAccount: function() {
        if (!this.currentUser) return;
        const uid = this.currentUser.id;
        LumenUI.showConfirm("¿Seguro que quieres eliminar tu cuenta? Esta acción no se puede deshacer.").then(confirmed => {
            if (!confirmed) return;
            supabase.auth.getSession()
                .then(({ data }) => {
                    const token = data.session?.access_token;
                    return fetch(`${supabaseConfig.url}/auth/v1/user`, {
                        method: 'DELETE',
                        headers: {
                            apikey: supabaseConfig.anonKey,
                            Authorization: `Bearer ${token}`
                        }
                    });
                })
                .then(res => {
                    if (!res.ok) {
                        return res.json().catch(() => ({})).then(body => {
                            throw new Error(body.msg || body.message || `Estado ${res.status}`);
                        });
                    }
                    return res.json();
                })
                .then(() => supabase.from('profiles').delete().eq('id', uid))
                .then(() => {
                    supabase.auth.signOut();
                    this.currentUser = null; this.userProfile = null; this.isAdmin = false;
                    this.updateUI(); LumenRouter.navigateTo('inicio');
                    LumenUI.showToast("Cuenta eliminada.", "success");
                })
                .catch(err => {
                    supabase.rpc('eliminar_mi_cuenta')
                        .then(({ error }) => {
                            if (error) throw new Error('No fue posible eliminar la cuenta. Contacta a un coordinador.');
                            return supabase.from('profiles').delete().eq('id', uid);
                        })
                        .then(() => {
                            supabase.auth.signOut();
                            this.currentUser = null; this.userProfile = null; this.isAdmin = false;
                            this.updateUI(); LumenRouter.navigateTo('inicio');
                            LumenUI.showToast("Cuenta eliminada.", "success");
                        })
                        .catch(() => LumenUI.showToast(LumenUI.getErrorMessage(err), 'error'));
                });
        });
    },
    requestAdmin: function() {
        if (!this.currentUser) return;
        if (this.userProfile.status === 'pending') return LumenUI.showToast('Espera a que tu cuenta sea aprobada antes de solicitar ser coordinador.', 'error');
        if (this.userProfile.role !== 'miembro') {
            return LumenUI.showToast('Debes ser miembro activo de Juvemar para solicitar ser coordinador.', 'error');
        }
        fetch('https://formsubmit.co/ajax/juvemar08@gmail.com', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: JSON.stringify({ _subject: `Solicitud Admin LUMEN`, email: this.currentUser.email, message: `${this.userProfile.nombre} solicita ser admin. UID: ${this.currentUser.id}` }) })
        .then(() => { LumenUI.showToast('Solicitud enviada.', 'success'); LumenData.saveNotification(`${this.userProfile.nombre} solicitó ser coordinador.`, false); })
        .catch(() => LumenUI.showToast('Error al enviar', 'error'));
    },
    requestJuvemarMembership: function() {
        if (!this.currentUser || this.userProfile.role !== 'global') return;
        LumenUI.showConfirm("¿Deseas solicitar el ingreso a Juvemar? Un coordinador revisará tu solicitud.").then(confirmed => {
            if(confirmed) {
                supabase.from('profiles').update({ role: 'miembro', status: 'pending' }).eq('id', this.currentUser.id)
                    .then(() => {
                        LumenData.saveNotification(`${this.userProfile.nombre} solicitó ingresar a Juvemar.`, false);
                        LumenUI.showToast('Solicitud enviada. Tus funciones de miembro se activarán al ser aprobado.', 'success');
                        return this.loadProfile(this.currentUser, { silent: true });
                    })
                    .catch(err => LumenUI.showToast(LumenUI.getErrorMessage(err), 'error'));
            }
        });
    }
};
