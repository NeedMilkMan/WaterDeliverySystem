// js/admin.js - Branch Admin & Delivery Operations
Object.assign(App.prototype, {
    async renderAdminDashboard() {
        await this.renderAdminReservations();
        await this.renderDrivers();
        await this.renderBranchInventory();
        await this.initDashboardMap('admin-map');
    },

    async getBranchReservations() {
        const branchId = await this.resolveBranchId();
        if (!branchId) return [];
        return await window.db.getReservations(null, branchId);
    },

    async updateDeliverySectionHeader(prefix) {
        const branchName = this.currentUser.branchName || 'Your Branch';
        const titleEl = document.getElementById(`${prefix}-delivery-title`);
        const subEl = document.getElementById(`${prefix}-delivery-subtitle`);
        const reservations = await this.getBranchReservations();

        if (titleEl) {
            titleEl.textContent = `Delivery Management — ${branchName}`;
        }
        if (subEl) {
            if (reservations.length === 0) {
                subEl.textContent = `No orders have been placed for ${branchName} yet. New customer bookings will appear here.`;
            } else {
                subEl.textContent = `Showing ${reservations.length} order(s) placed for ${branchName} only.`;
            }
        }
    },

    renderDeliveryRows(tbody, reservations, timeSlots, options = {}) {
        const { showBranch = false, colspan = 8 } = options;
        if (!tbody) return;
        tbody.innerHTML = '';

        if (reservations.length === 0) {
            tbody.innerHTML = `<tr><td colspan="${colspan}" style="text-align:center;">No deliveries for your branch yet.</td></tr>`;
            return;
        }

        reservations.forEach(r => {
            const tr = document.createElement('tr');
            const branchCell = showBranch
                ? `<td><span style="color:var(--primary); font-weight:500;">${r.branchName || 'Main'}</span></td>`
                : '';
            tr.innerHTML = `
                <td><strong>${r.referenceNumber}</strong></td>
                <td>
                    <div style="font-weight:500">${r.customerName}</div>
                    <div style="font-size:0.8rem; color:#64748b">${r.customerContact || ''}</div>
                </td>
                <td>
                    <div>${r.deliveryDate}</div>
                    <div style="font-size:0.8rem; color:#64748b">${timeSlots[r.timeSlotId] || '—'}</div>
                </td>
                <td><div style="max-width:200px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${r.address}">${r.address}</div></td>
                ${branchCell}
                <td>${r.assignedDriver ? r.assignedDriver : '<span style="color:#94a3b8; font-style:italic">Unassigned</span>'}</td>
                <td>${this.formatOrderTotal(r)}</td>
                <td>${this.getStatusBadge(r.status)}</td>
                <td>
                    <button class="btn-primary btn-small" onclick="app.showStatusModal(${r.id}, '${r.status}')">Update</button>
                </td>
            `;
            tbody.appendChild(tr);
        });
    },

    updateBranchDeliveryStats(reservations, prefix) {
        const today = new Date().toISOString().split('T')[0];
        const countEl = document.getElementById(`${prefix}-deliveries-count`);
        const pendingEl = document.getElementById(`${prefix}-pending-count`);
        const scheduledEl = document.getElementById(`${prefix}-scheduled-count`);
        const deliveredEl = document.getElementById(`${prefix}-delivered-count`);

        if (countEl) countEl.textContent = reservations.length;
        if (pendingEl) pendingEl.textContent = reservations.filter(r => r.status === 'Pending').length;
        if (scheduledEl) scheduledEl.textContent = reservations.filter(r => r.status === 'Scheduled' && r.deliveryDate === today).length;
        if (deliveredEl) deliveredEl.textContent = reservations.filter(r => r.status === 'Delivered' && r.deliveryDate === today).length;
    },

    async renderAdminReservations() {
        await this.updateDeliverySectionHeader('admin');
        const reservations = await this.getBranchReservations();
        const filter = document.getElementById('admin-status-filter').value;
        const rawTimeSlots = await window.db.getTimeSlots();
        const timeSlots = rawTimeSlots.reduce((acc, curr) => { acc[curr.id] = curr.label; return acc; }, {});

        let filtered = reservations;
        if (filter !== 'All') {
            filtered = reservations.filter(r => r.status === filter);
        }

        this.updateBranchDeliveryStats(reservations, 'admin');

        const tbody = document.getElementById('admin-reservations');
        this.renderDeliveryRows(tbody, filtered, timeSlots, { showBranch: false, colspan: 8 });
    },

    async showStatusModal(id, currentStatus) {
        document.getElementById('status-res-id').value = id;
        document.getElementById('status-select').value = currentStatus === 'Pending' ? 'Scheduled' : currentStatus;

        const branchRes = await this.getBranchReservations();
        let currentRes = branchRes.find(r => parseInt(r.id) === parseInt(id));
        if (!currentRes) {
            const allRes = await window.db.getReservations();
            currentRes = allRes.find(r => parseInt(r.id) === parseInt(id));
        }

        const driverSelect = document.getElementById('status-driver');
        if (driverSelect) {
            let drivers = await window.db.getDrivers(currentRes ? currentRes.branchId : null);
            drivers = drivers.filter(d => d.status === 'Available' || (currentRes && currentRes.assignedDriver === d.name));

            driverSelect.innerHTML = '<option value="">-- No Driver Assigned --</option>' +
                drivers.map(d => `<option value="${d.name}">${d.name} (${d.status})</option>`).join('');

            if (currentRes && currentRes.assignedDriver) {
                driverSelect.value = currentRes.assignedDriver;
            }
        }

        const modal = document.getElementById('modal-status');
        if (modal) modal.classList.add('active');
    },

    async handleStatusUpdate(e) {
        e.preventDefault();
        const id = parseInt(document.getElementById('status-res-id').value);
        const newStatus = document.getElementById('status-select').value;
        const driver = document.getElementById('status-driver').value || null;

        const res = await window.db.updateReservationStatus(id, newStatus, driver);

        // Customer notification is handled by DB trigger (trg_after_reservation_status_update)

        this.showToast('Status updated successfully', 'success');
        this.closeModal('modal-status');
        if (this.currentUser.role === 'admin') {
            await this.renderAdminDashboard();
        } else if (this.currentUser.role === 'owner') {
            await this.renderOwnerDashboard();
        }
    },

    async generateReport() {
        const reservations = await this.getBranchReservations();
        const branchSlug = (this.currentUser.branchName || 'branch').replace(/\s+/g, '_').toLowerCase();
        let csvContent = "data:text/csv;charset=utf-8,";
        csvContent += "Reference Number,Customer Name,Date,Status,Quantity,Container Type,Branch,Subtotal,Promo Code,Discount,Total\n";

        reservations.forEach(r => {
            const row = `${r.referenceNumber},"${r.customerName}",${r.deliveryDate},${r.status},${r.quantity},${r.containerSize},"${r.branchName || ''}",${r.subtotal ?? ''},${r.promoCode ?? ''},${r.discountAmount ?? ''},${r.totalPrice ?? ''}`;
            csvContent += row + "\n";
        });

        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `aquaflow_${branchSlug}_${new Date().toISOString().split('T')[0]}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        this.showToast('Report downloaded');
    },

    getStockBadge(stockLevel, minAlert) {
        if (stockLevel <= 0) {
            return `<span class="badge badge-cancelled">Out of Stock</span>`;
        } else if (stockLevel <= minAlert) {
            return `<span class="badge badge-pending">Low Stock</span>`;
        } else if (stockLevel <= minAlert * 2) {
            return `<span class="badge badge-scheduled">Moderate</span>`;
        }
        return `<span class="badge badge-success">OK</span>`;
    },

    async renderBranchInventory() {
        const branchId = await this.resolveBranchId();
        const inventory = await window.db.getInventory(branchId);
        const tbody = document.getElementById('admin-inventory-list');
        if (!tbody) return;
        tbody.innerHTML = '';

        const stockCount = document.getElementById('admin-stock-count');
        if (stockCount) stockCount.textContent = inventory ? inventory.reduce((s, i) => s + parseInt(i.stockLevel), 0) : 0;

        if (!inventory || inventory.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;">No inventory records yet. Click &laquo;+ Add / Restock&raquo; to add stock for this branch.</td></tr>`;
            return;
        }

        inventory.forEach(item => {
            const tr = document.createElement('tr');
            const lowStock = parseInt(item.stockLevel) <= parseInt(item.minStockAlert);
            const stockColor = item.stockLevel <= 0 ? '#ef4444' : lowStock ? '#f59e0b' : '#22c55e';
            const lastRestocked = new Date(item.lastRestocked).toLocaleDateString();
            tr.innerHTML = `
                <td>${item.containerType}</td>
                <td>
                    <span style="font-size:1.1rem; font-weight:700; color:${stockColor};">${item.stockLevel}</span>
                    <span style="font-size:0.75rem; color:#94a3b8;"> units</span>
                </td>
                <td>${item.minStockAlert}</td>
                <td>${this.getStockBadge(parseInt(item.stockLevel), parseInt(item.minStockAlert))}</td>
                <td>${lastRestocked}</td>
                <td style="display:flex; gap:0.4rem; flex-wrap:wrap;">
                    <button class="btn-primary btn-small" onclick="app.showInventoryModal(${item.id}, ${item.branchId}, '${item.containerType}', ${item.stockLevel}, ${item.minStockAlert})">Manage</button>
                </td>
            `;
            tbody.appendChild(tr);
        });
    },

    showInventoryModal(id = null, branchId = null, containerType = '5-Gallon Round', currentStock = 0, minAlert = 10) {
        document.getElementById('inv-record-id').value = id || '';
        document.getElementById('inv-branch-id').value = branchId || '';
        document.getElementById('inv-container-type').value = containerType;
        document.getElementById('inv-current-stock').textContent = currentStock;
        document.getElementById('inv-min-alert').value = minAlert;
        document.getElementById('inv-add-stock').value = '';
        const setStockEl = document.getElementById('inv-set-stock');
        if (setStockEl) setStockEl.value = '';

        this.switchInvMode('restock');

        const titleEl = document.getElementById('inv-modal-title');
        if (titleEl) titleEl.textContent = id ? `Manage: ${containerType}` : 'Add Inventory';

        const deleteBtn = document.getElementById('inv-delete-btn');
        if (deleteBtn) deleteBtn.style.display = id ? 'inline-flex' : 'none';

        const branchGroup = document.getElementById('inv-branch-group');
        if (!id && branchGroup) {
            branchGroup.style.display = 'block';
            const branchSelect = document.getElementById('inv-branch-select');
            if (branchSelect) this.populateBranchSelect(branchSelect, branchId);
        } else if (branchGroup) {
            branchGroup.style.display = 'none';
        }

        const modal = document.getElementById('modal-inventory');
        if (modal) modal.classList.add('active');
    },

    switchInvMode(mode) {
        const modeInput = document.getElementById('inv-mode');
        const addGroup = document.getElementById('inv-add-group');
        const setGroup = document.getElementById('inv-set-group');
        const tabRestock = document.getElementById('inv-tab-restock');
        const tabSet = document.getElementById('inv-tab-set');
        const submitBtn = document.getElementById('inv-submit-btn');

        if (modeInput) modeInput.value = mode;
        if (mode === 'restock') {
            if (addGroup) addGroup.style.display = 'block';
            if (setGroup) setGroup.style.display = 'none';
            if (tabRestock) { tabRestock.className = 'btn-primary'; tabRestock.style.cssText = 'flex:1;padding:0.4rem;border-radius:6px;font-size:0.85rem;'; }
            if (tabSet) { tabSet.className = 'btn-secondary'; tabSet.style.cssText = 'flex:1;padding:0.4rem;border-radius:6px;font-size:0.85rem;'; }
            if (submitBtn) submitBtn.textContent = 'Confirm Restock';
        } else {
            if (addGroup) addGroup.style.display = 'none';
            if (setGroup) setGroup.style.display = 'block';
            if (tabRestock) { tabRestock.className = 'btn-secondary'; tabRestock.style.cssText = 'flex:1;padding:0.4rem;border-radius:6px;font-size:0.85rem;'; }
            if (tabSet) { tabSet.className = 'btn-primary'; tabSet.style.cssText = 'flex:1;padding:0.4rem;border-radius:6px;font-size:0.85rem;'; }
            if (submitBtn) submitBtn.textContent = 'Set Stock';
        }
    },

    async deleteInventoryRecord() {
        const recordId = parseInt(document.getElementById('inv-record-id').value);
        const containerType = document.getElementById('inv-container-type').value;
        if (!recordId) return;
        if (!confirm(`Delete inventory record for "${containerType}"? This cannot be undone.`)) return;

        try {
            const res = await window.db.deleteInventory(recordId);
            if (res && res.error) {
                this.showToast('Failed to delete: ' + res.error, 'error');
                return;
            }
            this.showToast(`Inventory record for "${containerType}" deleted.`, 'warning');
            this.closeModal('modal-inventory');
            await this.renderBranchInventory();
        } catch (err) {
            console.error('Delete inventory error:', err);
            this.showToast('Cannot connect to server. Make sure XAMPP is running.', 'error');
        }
    },

    async handleInventorySubmit(e) {
        e.preventDefault();
        const btn = e.submitter || e.target.querySelector('button[type="submit"]');
        const originalText = btn ? btn.textContent : '';
        if (btn) { btn.disabled = true; btn.textContent = 'Saving...'; }

        try {
            const recordId = document.getElementById('inv-record-id').value;
            const containerType = document.getElementById('inv-container-type').value;
            const minAlert = parseInt(document.getElementById('inv-min-alert').value) || 10;
            const mode = document.getElementById('inv-mode')?.value || 'restock';

            let branchId = parseInt(document.getElementById('inv-branch-id').value);
            if (!branchId) {
                const sel = document.getElementById('inv-branch-select');
                branchId = sel ? parseInt(sel.value) : null;
            }
            if (!branchId) {
                branchId = await this.resolveBranchId();
            }

            if (!branchId) {
                this.showToast('Could not determine branch. Update your branch profile first.', 'error');
                return;
            }

            const payload = { branchId, containerType, minStockAlert: minAlert };
            if (recordId) payload.id = parseInt(recordId);

            if (mode === 'set') {
                const setVal = parseInt(document.getElementById('inv-set-stock')?.value);
                if (isNaN(setVal) || setVal < 0) {
                    this.showToast('Please enter a valid stock value (0 or more).', 'error');
                    return;
                }
                payload.setStock = setVal;
                const res = await window.db.updateInventory(payload);
                if (res && res.error) { this.showToast('Failed to update inventory: ' + res.error, 'error'); return; }
                this.showToast(`Stock for ${containerType} set to ${res.stockLevel} unit(s).`, 'success');
            } else {
                const addStock = parseInt(document.getElementById('inv-add-stock').value) || 0;
                if (addStock <= 0) {
                    this.showToast('Please enter a positive restock quantity.', 'error');
                    return;
                }
                payload.addStock = addStock;
                const res = await window.db.updateInventory(payload);
                if (res && res.error) { this.showToast('Failed to update inventory: ' + res.error, 'error'); return; }
                this.showToast(`Restocked ${addStock} unit(s) of ${containerType}. New total: ${res.stockLevel}.`, 'success');
            }

            this.closeModal('modal-inventory');
            document.getElementById('form-inventory').reset();
            if (this.currentUser.role === 'admin') {
                await this.renderBranchInventory();
            } else {
                await this.renderInventoryReadOnly();
            }
        } catch (err) {
            console.error('Inventory error:', err);
            this.showToast('Cannot connect to server. Make sure XAMPP is running.', 'error');
        } finally {
            if (btn) { btn.disabled = false; btn.textContent = originalText; }
        }
    },

    async renderDrivers() {
        const branches = await window.db.getBranches();
        const branchMap = branches.reduce((acc, curr) => { acc[curr.id] = curr.branchName; return acc; }, {});

        const feedbacks = await window.db.getFeedbacks();
        const driverStats = {};

        feedbacks.forEach(f => {
            const name = f.driverName || 'Unknown Driver';
            if (!driverStats[name]) driverStats[name] = { total: 0, count: 0 };
            driverStats[name].total += parseInt(f.rating);
            driverStats[name].count += 1;
        });

        let drivers = [];
        const branchId = await this.resolveBranchId();
        drivers = await window.db.getDrivers(branchId);

        const targetId = 'admin-driver-list';
        const tbody = document.getElementById(targetId);
        if (!tbody) return;
        tbody.innerHTML = '';

        if (drivers.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;">No drivers found.</td></tr>`;
            return;
        }

        drivers.forEach(d => {
            const tr = document.createElement('tr');
            let statusBadge = '';
            if (d.status === 'Available') statusBadge = '<span class="badge badge-success">Available</span>';
            else if (d.status === 'On Delivery') statusBadge = '<span class="badge badge-out">On Delivery</span>';
            else statusBadge = '<span class="badge badge-cancelled">Unavailable</span>';

            const stats = driverStats[d.name];
            let avg = "0.0";
            let stars = "";
            let count = 0;
            if (stats) {
                avg = (stats.total / stats.count).toFixed(1);
                stars = '⭐'.repeat(Math.round(avg));
                count = stats.count;
            } else {
                stars = '<span style="color:#94a3b8">-</span>';
            }

            tr.innerHTML = `
                <td><strong>${d.name}</strong></td>
                <td>${avg} ${stars}</td>
                <td>${count} reviews</td>
                <td>${statusBadge}</td>
                <td>
                    <select onchange="app.toggleDriverStatus(${d.id}, this.value)" style="padding: 0.2rem;" ${d.status === 'On Delivery' ? 'disabled title="Cannot change while on delivery"' : ''}>
                        <option value="Available" ${d.status === 'Available' ? 'selected' : ''}>Available</option>
                        <option value="Unavailable" ${d.status === 'Unavailable' ? 'selected' : ''}>Unavailable</option>
                    </select>
                </td>
                <td>
                    <button class="btn-primary btn-small" style="margin-right: 5px;" onclick="app.showDriverReviews(this.dataset.name)" data-name="${d.name}">Reviews</button>
                    <button class="btn-secondary btn-small" style="color:red; border-color:red;" onclick="app.deleteDriverData(${d.id})">Remove</button>
                </td>
            `;
            tbody.appendChild(tr);
        });
    },

    async showDriverReviews(driverName) {
        const nameEl = document.getElementById('reviews-driver-name');
        const listEl = document.getElementById('reviews-list');

        if (nameEl) nameEl.textContent = `Reviews for ${driverName}`;
        if (listEl) {
            listEl.innerHTML = '';
            const feedbacks = await window.db.getFeedbacks();
            const driverFeedbacks = feedbacks.filter(f => f.driverName === driverName);

            if (driverFeedbacks.length === 0) {
                listEl.innerHTML = '<p style="color: var(--text-muted);">No reviews yet for this driver.</p>';
            } else {
                driverFeedbacks.forEach(f => {
                    const div = document.createElement('div');
                    div.style.borderBottom = '1px solid rgba(255,255,255,0.1)';
                    div.style.padding = '10px 0';

                    const stars = '⭐'.repeat(parseInt(f.rating));
                    div.innerHTML = `
                        <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
                            <strong>${stars}</strong>
                            <small style="color: #94a3b8;">${new Date(f.createdAt).toLocaleDateString()}</small>
                        </div>
                        <p style="margin: 0; font-size: 0.9rem; color: #cbd5e1;">${f.comments ? f.comments.replace(/</g, '&lt;') : '<i>No comments provided.</i>'}</p>
                    `;
                    listEl.appendChild(div);
                });
            }
        }

        const modal = document.getElementById('modal-driver-reviews');
        if (modal) modal.classList.add('active');
    },

    async showDriverModal() {
        const branchSelect = document.getElementById('driver-branch');
        const branchGroup = document.getElementById('driver-branch-group');

        if (branchGroup) branchGroup.style.display = 'none';
        if (branchSelect) branchSelect.required = false;

        const driverNameEl = document.getElementById('driver-name');
        if (driverNameEl) driverNameEl.value = '';
        
        const modal = document.getElementById('modal-driver');
        if (modal) modal.classList.add('active');
    },

    async handleDriverSubmit(e) {
        e.preventDefault();
        const btn = e.submitter || e.target.querySelector('button[type="submit"]');
        const originalText = btn ? btn.textContent : '';
        if (btn) { btn.disabled = true; btn.textContent = 'Adding...'; }

        try {
            const name = document.getElementById('driver-name').value.trim();
            if (!name) {
                this.showToast('Driver name cannot be empty.', 'error');
                return;
            }
            let branchId;
            branchId = await this.resolveBranchId();
            if (!branchId) {
                this.showToast('Could not determine your branch. Update your branch profile first.', 'error');
                return;
            }

            const res = await window.db.createDriver({ name, branchId: parseInt(branchId) });
            if (res && res.error) {
                this.showToast('Failed to add driver: ' + res.error, 'error');
                return;
            }
            this.showToast('Driver added successfully!', 'success');
            this.closeModal('modal-driver');
            document.getElementById('form-driver').reset();
            await this.renderAdminDashboard();
        } catch (err) {
            console.error('Driver submit error:', err);
            this.showToast('Cannot connect to server. Make sure XAMPP is running.', 'error');
        } finally {
            if (btn) { btn.disabled = false; btn.textContent = originalText; }
        }
    },

    async toggleDriverStatus(id, newStatus) {
        await window.db.updateDriverStatus(id, newStatus);
        this.showToast('Driver status updated', 'info');
        await this.renderDrivers();
    },

    async deleteDriverData(id) {
        await window.db.deleteDriver(id);
        this.showToast('Driver removed', 'warning');
        await this.renderDrivers();
    },

    async processSubscriptions() {
        if (!confirm('Run the subscription engine to generate weekly reservations?')) return;
        try {
            const res = await window.db.processSubscriptions();
            if (res && res.error) {
                this.showToast('Error processing subscriptions: ' + res.error, 'error');
                return;
            }
            const count = (res && res.createdCount != null) ? res.createdCount : 0;
            this.showToast(`Processed subscriptions. Created ${count} new deliveries.`, 'success');
            if (this.currentUser.role === 'admin') await this.renderAdminDashboard();
        } catch (err) {
            console.error('processSubscriptions error:', err);
            this.showToast('Cannot connect to server. Make sure XAMPP is running.', 'error');
        }
    }
});
