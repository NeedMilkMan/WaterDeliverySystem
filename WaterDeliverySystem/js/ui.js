// js/ui.js - UI and Formatting Utilities
Object.assign(App.prototype, {
    formatCurrency(amount) {
        const value = parseFloat(amount);
        if (isNaN(value)) return '—';
        return `₱${value.toFixed(2)}`;
    },

    formatOrderTotal(reservation) {
        if (reservation.totalPrice != null && reservation.totalPrice !== '') {
            const total = parseFloat(reservation.totalPrice);
            const discount = parseFloat(reservation.discountAmount) || 0;
            if (discount > 0 && reservation.promoCode) {
                return `<div>${this.formatCurrency(total)}</div>
                    <div style="font-size:0.75rem; color:#22c55e;">${reservation.promoCode}: -${this.formatCurrency(discount)}</div>`;
            }
            return this.formatCurrency(total);
        }
        const qty = parseInt(reservation.quantity) || 1;
        const unit = this.prices[reservation.containerSize] || 80;
        return this.formatCurrency(unit * qty);
    },

    getStatusBadge(status) {
        let cls = '';
        if (status === 'Pending') cls = 'badge-pending';
        if (status === 'Scheduled') cls = 'badge-scheduled';
        if (status === 'Out for Delivery') cls = 'badge-out';
        if (status === 'Delivered') cls = 'badge-delivered';
        if (status === 'Cancelled') cls = 'badge-cancelled';
        return `<span class="badge ${cls}">${status}</span>`;
    },

    showToast(message, type = 'info') {
        const container = document.getElementById('toast-container');
        if (!container) return;
        const toast = document.createElement('div');
        toast.className = 'toast';

        const icon = type === 'success' ? '✅' : type === 'error' ? '❌' : type === 'warning' ? '⚠️' : 'ℹ️';
        toast.innerHTML = `<span>${icon}</span> <span>${message}</span>`;

        container.appendChild(toast);

        setTimeout(() => {
            toast.classList.add('fade-out');
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    },

    closeModal(id) {
        const modal = document.getElementById(id);
        if (modal) modal.classList.remove('active');
    },

    showProfileModal() {
        const isBranchAccount = this.currentUser.role === 'admin';
        const modalTitle = document.querySelector('#modal-profile .modal-header h2');
        const addressLabel = document.getElementById('profile-address-label');
        const addressHint = document.getElementById('profile-address-hint');
        const addressInput = document.getElementById('profile-address');

        if (modalTitle) {
            modalTitle.textContent = isBranchAccount ? 'Update Branch Location' : 'Update Location';
        }
        if (addressLabel) {
            addressLabel.textContent = isBranchAccount ? 'Branch Address' : 'Delivery Address';
        }
        if (addressHint) {
            addressHint.textContent = isBranchAccount
                ? 'Saved here and shown to all customers under Available Branches. Coordinates are detected automatically.'
                : 'We will automatically find the coordinates for this address.';
        }
        if (addressInput) {
            addressInput.placeholder = isBranchAccount
                ? 'Complete branch address...'
                : 'Complete address...';
        }

        const modal = document.getElementById('modal-profile');
        if (modal) modal.classList.add('active');
        if (addressInput) addressInput.value = this.currentUser.address || '';

        const branchGroup = document.getElementById('profile-branch-group');
        const branchNameInput = document.getElementById('profile-branch-name');
        if (isBranchAccount) {
            if (branchGroup) branchGroup.style.display = 'block';
            if (branchNameInput) branchNameInput.value = this.currentUser.branchName || '';
        } else {
            if (branchGroup) branchGroup.style.display = 'none';
        }
    },

    async handleProfileUpdate(e) {
        e.preventDefault();
        const address = document.getElementById('profile-address').value.trim();
        const isBranchAccount = this.currentUser.role === 'admin';
        let lat = parseFloat(this.currentUser.lat);
        let lng = parseFloat(this.currentUser.lng);

        if (address !== (this.currentUser.address || '').trim()) {
            try {
                const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(address)}`);
                const data = await res.json();
                if (data && data.length > 0) {
                    lat = parseFloat(data[0].lat);
                    lng = parseFloat(data[0].lon);
                } else if (isBranchAccount) {
                    this.showToast('Could not pinpoint branch address. Using default coordinates.', 'warning');
                    lat = 14.5995;
                    lng = 120.9842;
                }
            } catch (err) {
                console.error('Geocoding failed', err);
                if (isBranchAccount) {
                    lat = 14.5995;
                    lng = 120.9842;
                }
            }
        }

        let branchName = null;
        if (isBranchAccount) {
            branchName = document.getElementById('profile-branch-name').value.trim() || this.currentUser.branchName || 'New Branch';
            if (!address) {
                this.showToast('Branch address is required.', 'error');
                return;
            }
            if (!branchName) {
                this.showToast('Branch name is required.', 'error');
                return;
            }
        }

        const updatedUser = await window.db.updateUserLocation(this.currentUser.id, address, lat, lng, branchName);
        if (updatedUser && !updatedUser.error) {
            this.currentUser = updatedUser;
            sessionStorage.setItem('currentUser', JSON.stringify(updatedUser));
            const msg = isBranchAccount
                ? 'Branch address saved. Customers can now see this branch in Available Branches.'
                : 'Location updated successfully!';
            this.showToast(msg, 'success');
            this.closeModal('modal-profile');
            await this.route();
        } else {
            this.showToast('Failed to update location.', 'error');
        }
    },

    async resolveBranchId() {
        if (!this.currentUser) return null;
        // owner (Super Admin) has no branch — return null
        if (this.currentUser.role === 'owner') return null;
        if (this.currentUser.role === 'admin') {
            if (this.currentUser.branchName) {
                const branches = await window.db.getBranches();
                const match = branches.find(b => b.branchName === this.currentUser.branchName);
                if (match) return parseInt(match.id);
            }
            return parseInt(this.currentUser.id);
        }
        return null;
    },

    updateNav() {
        const navLinks = document.getElementById('navLinks');
        if (!navLinks) return;
        if (!this.currentUser) {
            const isAuthActive = document.getElementById('view-auth')?.classList.contains('active');
            if (isAuthActive) {
                navLinks.innerHTML = `<button class="nav-btn" onclick="app.showLandingView()">Home</button>`;
            } else {
                navLinks.innerHTML = `<button class="nav-btn" onclick="app.showAuthView('customer')">Login / Sign Up</button>`;
            }
        } else {
            const isBranchAccount = this.currentUser.role === 'admin';
            const isOwner = this.currentUser.role === 'owner';
            const profileBtnLabel = isBranchAccount ? 'Update Branch' : 'Update Location';
            const profileBtn = isOwner
                ? ''
                : `<button class="nav-btn" onclick="app.showProfileModal()" style="margin-right: 1rem;">${profileBtnLabel}</button>`;
            navLinks.innerHTML = `
                <span style="font-weight: 500; margin-right: 1rem;">Hello, ${this.currentUser.name}</span>
                ${profileBtn}
                <button class="nav-btn" onclick="app.logout()">Logout</button>
            `;
        }
    },

    async updateBookingPriceSummary() {
        const container = document.getElementById('book-container')?.value || '5-Gallon Round';
        const quantity = parseInt(document.getElementById('book-qty')?.value) || 1;
        const promoCode = this.appliedPromo?.code || null;

        let pricing;
        try {
            pricing = await window.db.previewOrderPrice(container, quantity, promoCode);
        } catch (err) {
            const unitPrice = this.prices[container] || 80;
            const subtotal = unitPrice * quantity;
            let discountAmount = 0;
            if (this.appliedPromo) {
                if (this.appliedPromo.discountType === 'percentage') {
                    discountAmount = subtotal * (this.appliedPromo.discountValue / 100);
                } else {
                    discountAmount = Math.min(parseFloat(this.appliedPromo.discountValue), subtotal);
                }
            }
            pricing = {
                containerSize: container,
                quantity,
                unitPrice,
                subtotal,
                promoCode: this.appliedPromo?.code || null,
                discountAmount: Math.round(discountAmount * 100) / 100,
                totalPrice: Math.round((subtotal - discountAmount) * 100) / 100
            };
        }

        const labelEl = document.getElementById('ps-label');
        const subtotalEl = document.getElementById('ps-subtotal');
        const discountRow = document.getElementById('ps-discount-row');
        const promoCodeEl = document.getElementById('ps-promo-code');
        const discountEl = document.getElementById('ps-discount');
        const totalEl = document.getElementById('ps-total');

        if (labelEl) labelEl.textContent = `${pricing.containerSize} × ${pricing.quantity}`;
        if (subtotalEl) subtotalEl.textContent = this.formatCurrency(pricing.subtotal);
        if (discountRow) {
            if (pricing.discountAmount > 0 && pricing.promoCode) {
                discountRow.style.display = 'flex';
                if (promoCodeEl) promoCodeEl.textContent = pricing.promoCode;
                if (discountEl) discountEl.textContent = `-${this.formatCurrency(pricing.discountAmount)}`;
            } else {
                discountRow.style.display = 'none';
            }
        }
        if (totalEl) totalEl.textContent = this.formatCurrency(pricing.totalPrice);
    },

    updateSubscriptionPriceSummary() {
        const container = document.getElementById('sub-container')?.value || '5-Gallon Round';
        const quantity = parseInt(document.getElementById('sub-qty')?.value) || 1;
        const unitPrice = this.prices[container] || 80;
        const total = unitPrice * quantity;

        const labelEl = document.getElementById('sub-price-label');
        const totalEl = document.getElementById('sub-price-total');
        const estEl = document.getElementById('sub-price-est');
        if (labelEl) labelEl.textContent = `${container} × ${quantity}`;
        if (totalEl) totalEl.textContent = this.formatCurrency(total);
        if (estEl) estEl.textContent = this.formatCurrency(total);
    },

    async loadTemplates() {
        const templates = [
            { id: 'view-landing', url: 'html/view-landing.html' },
            { id: 'view-auth', url: 'html/view-auth.html' },
            { id: 'view-customer', url: 'html/view-customer.html' },
            { id: 'view-owner', url: 'html/view-owner.html' },
            { id: 'view-admin', url: 'html/view-admin.html' }
        ];

        await Promise.all(templates.map(async t => {
            const el = document.getElementById(t.id);
            if (el) {
                const res = await fetch(t.url + '?v=8');
                el.innerHTML = await res.text();
            }
        }));

        const modalsRes = await fetch('html/modals.html?v=8');
        const modalsContainer = document.getElementById('modals-container');
        if (modalsContainer) {
            modalsContainer.innerHTML = await modalsRes.text();
        }
    }
});
