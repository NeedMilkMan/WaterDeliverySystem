// js/auth.js - Authentication Operations
Object.assign(App.prototype, {
    async handleLogin(e) {
        e.preventDefault();
        const btn = e.submitter || e.target.querySelector('button[type="submit"]');
        const originalText = btn ? btn.textContent : '';
        if (btn) { btn.disabled = true; btn.textContent = 'Signing in...'; }

        try {
            const email = document.getElementById('login-email').value.trim();
            const password = document.getElementById('login-password').value;

            const user = await window.db.getUserByEmail(email);

            if (!user || user.error) {
                this.showToast('Invalid email or password', 'error');
                return;
            }

            if (user.password !== password) {
                this.showToast('Invalid email or password', 'error');
                return;
            }

            if (user.role !== this.authRole) {
                this.showToast(`Access denied. Please use the ${user.role} portal.`, 'error');
                return;
            }

            this.currentUser = user;
            sessionStorage.setItem('currentUser', JSON.stringify(user));
            this.showToast('Login successful! Welcome back, ' + user.name, 'success');
            this.updateNav();
            await this.route();
        } catch (err) {
            console.error('Login error:', err);
            this.showToast('Cannot connect to server. Make sure XAMPP is running.', 'error');
        } finally {
            if (btn) { btn.disabled = false; btn.textContent = originalText; }
        }
    },

    async handleRegister(e) {
        e.preventDefault();
        const btn = e.submitter || e.target.querySelector('button[type="submit"]');
        const originalText = btn ? btn.textContent : '';
        if (btn) { btn.disabled = true; btn.textContent = 'Creating account...'; }

        try {
            const email = document.getElementById('reg-email').value.trim();

            const existing = await window.db.getUserByEmail(email);
            if (existing && !existing.error) {
                this.showToast('Email already registered', 'error');
                return;
            }

            const address = document.getElementById('reg-address').value;
            let lat = null;
            let lng = null;

            try {
                const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(address)}`);
                const data = await res.json();
                if (data && data.length > 0) {
                    lat = parseFloat(data[0].lat);
                    lng = parseFloat(data[0].lon);
                }
            } catch (err) {
                console.warn('Geocoding failed, coordinates will be null:', err);
            }

            const user = {
                name: document.getElementById('reg-name').value,
                email: email,
                contact: document.getElementById('reg-contact').value,
                address: address,
                password: document.getElementById('reg-password').value,
                role: this.authRole,
                lat: lat,
                lng: lng
            };

            if (this.authRole === 'admin') {
                user.branchName = document.getElementById('reg-branch-name').value.trim() || 'New Branch';
                if (lat === null || lng === null) {
                    this.showToast('Could not pinpoint branch address. Using default coordinates.', 'warning');
                    user.lat = 14.5995;
                    user.lng = 120.9842;
                }
            } else {
                user.branchName = null;
            }

            const newUser = await window.db.createUser(user);
            if (!newUser || newUser.error) {
                this.showToast('Registration failed: ' + (newUser?.error || 'Unknown error'), 'error');
                return;
            }

            this.currentUser = newUser;
            sessionStorage.setItem('currentUser', JSON.stringify(newUser));
            this.showToast('Account created! Welcome, ' + newUser.name, 'success');
            this.updateNav();
            await this.route();
        } catch (err) {
            console.error('Register error:', err);
            this.showToast('Cannot connect to server. Make sure XAMPP is running.', 'error');
        } finally {
            if (btn) { btn.disabled = false; btn.textContent = originalText; }
        }
    },

    async logout() {
        this.currentUser = null;
        sessionStorage.removeItem('currentUser');
        this.showToast('Logged out successfully');
        this.updateNav();
        await this.route();
    },

    switchAuthTab(tab, evt) {
        document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
        document.querySelectorAll('.auth-form').forEach(form => form.classList.remove('active'));

        if (evt && evt.target) {
            evt.target.classList.add('active');
        } else {
            document.querySelectorAll('.tab-btn').forEach(btn => {
                if (btn.textContent.toLowerCase().includes(tab)) btn.classList.add('active');
            });
        }
        document.getElementById(`form-${tab}`).classList.add('active');
    },

    setAuthRole(role) {
        this.authRole = role;
        const btnCustomer = document.getElementById('btn-role-customer');
        const btnAdmin = document.getElementById('btn-role-admin');
        const btnOwner = document.getElementById('btn-role-owner');
        const authTitle = document.getElementById('auth-title');
        const authSubtitle = document.getElementById('auth-subtitle');

        [btnCustomer, btnAdmin, btnOwner].forEach(btn => {
            if (btn) {
                btn.className = 'btn-secondary';
                btn.style = 'flex:1; padding: 0.5rem; border-radius: 6px;';
            }
        });

        if (role === 'customer') {
            if (btnCustomer) btnCustomer.className = 'btn-primary';
            if (authTitle) authTitle.innerText = 'Welcome to AquaFlow';
            if (authSubtitle) authSubtitle.innerText = 'Pure water, delivered on your schedule.';
        } else if (role === 'admin') {
            if (btnAdmin) btnAdmin.className = 'btn-primary';
            if (authTitle) authTitle.innerText = 'Owner Portal';
            if (authSubtitle) authSubtitle.innerText = 'Manage deliveries and schedules.';
        } else if (role === 'owner') {
            if (btnOwner) btnOwner.className = 'btn-primary';
            if (authTitle) authTitle.innerText = 'Admin Portal';
            if (authSubtitle) authSubtitle.innerText = 'Manage system, admins, and users.';
        }

        const registerTabBtn = document.querySelector('.tab-btn:nth-child(2)');
        if (role === 'owner') {
            if (registerTabBtn) registerTabBtn.style.display = 'none';
            this.switchAuthTab('login');
            document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
            const loginTab = document.querySelector('.tab-btn:nth-child(1)');
            if (loginTab) loginTab.classList.add('active');
        } else {
            if (registerTabBtn) registerTabBtn.style.display = '';
        }

        const regBranch = document.getElementById('reg-branch-group');
        if (regBranch) {
            regBranch.style.display = role === 'admin' ? 'block' : 'none';
        }

        this.updateAuthAddressLabels(role);
    },

    updateAuthAddressLabels(role) {
        const regLabel = document.getElementById('reg-address-label');
        const regHint = document.getElementById('reg-address-hint');
        const regAddress = document.getElementById('reg-address');
        const isBranchPortal = role === 'admin';

        if (regLabel) {
            regLabel.textContent = isBranchPortal ? 'Branch Address' : 'Delivery Address';
        }
        if (regHint) {
            regHint.style.display = isBranchPortal ? 'block' : 'none';
        }
        if (regAddress) {
            regAddress.placeholder = isBranchPortal
                ? 'Complete branch address (shown to customers)...'
                : 'Complete address...';
        }
    }
});
