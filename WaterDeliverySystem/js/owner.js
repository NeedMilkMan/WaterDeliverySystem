// js/owner.js - System Owner & Super Admin Dashboard Features
Object.assign(App.prototype, {
    async renderOwnerDashboard() {
        await this.renderOwnerBranches();
        await this.renderOwnerUsers();
        await this.renderPromotions();
        await this.renderInventoryReadOnly();
        await this.initDashboardMap('owner-map');
    },

    async renderOwnerBranches() {
        await this.loadBranches();
        const tbody = document.getElementById('owner-branches-list');
        if (!tbody) return;
        tbody.innerHTML = '';

        if (this.branches.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;">No branches yet. Add your first branch above.</td></tr>';
            return;
        }

        this.branches.forEach(b => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><strong>${b.branchName}</strong></td>
                <td>${b.contact || '—'}</td>
                <td>${b.address || '—'}</td>
                <td>${b.email || '—'}</td>
            `;
            tbody.appendChild(tr);
        });
    },

    async renderOwnerUsers() {
        const users = await window.db.getUsers();
        const usersCount = document.getElementById('owner-users-count');
        const adminsCount = document.getElementById('owner-admins-count');
        if (usersCount) usersCount.textContent = users.length;
        if (adminsCount) adminsCount.textContent = users.filter(u => u.role === 'admin').length;

        const tbody = document.getElementById('owner-users-list');
        if (!tbody) return;
        tbody.innerHTML = '';

        // Friendly display labels mapped from raw DB roles
        const roleLabel = { customer: 'Customer', admin: 'Owner', owner: 'Super Admin' };
        const roleBadgeClass = { admin: 'badge-out', owner: 'badge-scheduled', customer: 'badge-pending' };

        users.forEach(u => {
            if (parseInt(u.id) === parseInt(this.currentUser.id)) return;

            const tr = document.createElement('tr');
            const badgeCls = roleBadgeClass[u.role] || 'badge-pending';
            const label    = roleLabel[u.role] || u.role;
            tr.innerHTML = `
                <td><strong>${u.name}</strong></td>
                <td>${u.email}</td>
                <td>${u.contact || '—'}</td>
                <td><span class="badge ${badgeCls}">${label}</span></td>
                <td>
                    <select
                        onchange="app.changeUserRole(${u.id}, this.value, this)"
                        style="padding:0.3rem 0.5rem; border-radius:6px; background:var(--glass-bg); color:var(--text-primary); border:1px solid rgba(255,255,255,0.15); cursor:pointer;"
                    >
                        <option value="customer" ${u.role === 'customer' ? 'selected' : ''}>Customer</option>
                        <option value="admin"    ${u.role === 'admin'    ? 'selected' : ''}>Owner</option>
                        <option value="owner"    ${u.role === 'owner'    ? 'selected' : ''}>Super Admin</option>
                    </select>
                </td>
                <td>
                    <button class="btn-secondary btn-small" style="color:red; border-color:red;" onclick="app.deleteUser(${u.id})">Delete</button>
                </td>
            `;
            tbody.appendChild(tr);
        });
    },

    async deleteUser(id) {
        if (confirm('Delete this user account? This cannot be undone.')) {
            await window.db.deleteUser(id);
            this.showToast('User deleted', 'warning');
            await this.renderOwnerUsers();
        }
    },

    async changeUserRole(id, newRole, selectEl) {
        const friendlyLabel = { customer: 'Customer', admin: 'Owner', owner: 'Super Admin' };
        try {
            const updated = await window.db.updateUserRole(id, newRole);
            if (updated && updated.error) {
                this.showToast('Failed to update role: ' + updated.error, 'error');
                return;
            }
            this.showToast(`Role updated to "${friendlyLabel[newRole] || newRole}" for ${updated.name}.`, 'success');
            await this.renderOwnerUsers();
        } catch (err) {
            console.error('changeUserRole error:', err);
            this.showToast('Cannot connect to server. Make sure XAMPP is running.', 'error');
        }
    },

    async renderInventoryReadOnly() {
        const inventory = await window.db.getInventory();
        const tbody = document.getElementById('owner-inventory-list');
        if (!tbody) return;
        tbody.innerHTML = '';

        if (!inventory || inventory.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;">No inventory data from any branch yet.</td></tr>`;
            return;
        }

        inventory.forEach(item => {
            const tr = document.createElement('tr');
            const lowStock = parseInt(item.stockLevel) <= parseInt(item.minStockAlert);
            const stockColor = item.stockLevel <= 0 ? '#ef4444' : lowStock ? '#f59e0b' : '#22c55e';
            const lastRestocked = new Date(item.lastRestocked).toLocaleDateString();
            tr.innerHTML = `
                <td><strong>${item.branchName || '—'}</strong></td>
                <td>${item.containerType}</td>
                <td>
                    <span style="font-size:1.1rem; font-weight:700; color:${stockColor};">${item.stockLevel}</span>
                    <span style="font-size:0.75rem; color:#94a3b8;"> units</span>
                </td>
                <td>${item.minStockAlert}</td>
                <td>${this.getStockBadge(parseInt(item.stockLevel), parseInt(item.minStockAlert))}</td>
                <td>${lastRestocked}</td>
            `;
            tbody.appendChild(tr);
        });
    },

    showBranchModal() {
        const form = document.getElementById('form-branch');
        if (form) form.reset();
        const pwInput = document.getElementById('branch-password');
        if (pwInput) pwInput.value = 'password';
        const modal = document.getElementById('modal-branch');
        if (modal) modal.classList.add('active');
    },

    async handleBranchSubmit(e) {
        e.preventDefault();
        const btn = e.submitter || e.target.querySelector('button[type="submit"]');
        const originalText = btn ? btn.textContent : '';
        if (btn) { btn.disabled = true; btn.textContent = 'Creating...'; }

        try {
            const address = document.getElementById('branch-address').value.trim();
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
                console.warn('Branch geocoding failed:', err);
            }

            if (lat === null || lng === null) {
                this.showToast('Could not pinpoint address. Using default coordinates.', 'warning');
                lat = 14.5995;
                lng = 120.9842;
            }

            const branch = {
                branchName: document.getElementById('branch-name').value.trim(),
                name: document.getElementById('branch-manager').value.trim(),
                email: document.getElementById('branch-email').value.trim(),
                contact: document.getElementById('branch-contact').value.trim(),
                address: address,
                password: document.getElementById('branch-password').value,
                lat,
                lng
            };

            const res = await window.db.createBranch(branch);
            if (res && res.error) {
                this.showToast('Failed to create branch: ' + res.error, 'error');
                return;
            }

            await this.loadBranches();
            this.showToast(`Branch "${res.branchName}" created. All customers can now see and book from this branch.`, 'success');
            this.closeModal('modal-branch');
            await this.renderOwnerBranches();
            await this.initDashboardMap('owner-map');

            const driverBranchSelect = document.getElementById('driver-branch');
            if (driverBranchSelect) {
                this.populateBranchSelect(driverBranchSelect);
            }
        } catch (err) {
            console.error('Branch create error:', err);
            this.showToast('Cannot connect to server. Make sure XAMPP is running.', 'error');
        } finally {
            if (btn) { btn.disabled = false; btn.textContent = originalText; }
        }
    },

    async renderPromotions() {
        const promotions = await window.db.getPromotions();
        const tbody = document.getElementById('owner-promo-list');
        if (!tbody) return;
        tbody.innerHTML = '';

        if (promotions.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;">No promotions found.</td></tr>`;
            return;
        }

        promotions.forEach(p => {
            const tr = document.createElement('tr');
            const discount = p.discountType === 'percentage' ? `${p.discountValue}%` : `₱${p.discountValue}`;
            tr.innerHTML = `
                <td><strong>${p.code}</strong></td>
                <td>${discount}</td>
                <td>${p.validUntil || 'No Expiry'}</td>
                <td>${p.usageLimit || 'Unlimited'}</td>
                <td>${p.timesUsed}</td>
                <td>${parseInt(p.isActive) ? '<span class="badge badge-success">Active</span>' : '<span class="badge badge-cancelled">Inactive</span>'}</td>
            `;
            tbody.appendChild(tr);
        });
    },

    showPromotionModal() {
        const modal = document.getElementById('modal-promotion');
        if (modal) modal.classList.add('active');
    },

    async handlePromotionSubmit(e) {
        e.preventDefault();
        const btn = e.submitter || e.target.querySelector('button[type="submit"]');
        const originalText = btn ? btn.textContent : '';
        if (btn) { btn.disabled = true; btn.textContent = 'Creating...'; }

        try {
            const promo = {
                code: document.getElementById('promo-code').value.toUpperCase().trim(),
                discountType: document.getElementById('promo-type').value,
                discountValue: parseFloat(document.getElementById('promo-value').value),
                validUntil: document.getElementById('promo-valid').value || null,
                usageLimit: parseInt(document.getElementById('promo-limit').value) || 0
            };

            const res = await window.db.createPromotion(promo);
            if (res && res.error) {
                this.showToast('Failed to create promo: ' + res.error, 'error');
                return;
            }
            this.showToast('Promo code created successfully!', 'success');
            this.closeModal('modal-promotion');
            document.getElementById('form-promotion').reset();
            await this.renderPromotions();
        } catch (err) {
            console.error('Promotion error:', err);
            this.showToast('Cannot connect to server. Make sure XAMPP is running.', 'error');
        } finally {
            if (btn) { btn.disabled = false; btn.textContent = originalText; }
        }
    }
});
