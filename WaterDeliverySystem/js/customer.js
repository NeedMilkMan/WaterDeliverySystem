// js/customer.js - Customer Portal Dashboard and Booking Actions
Object.assign(App.prototype, {
    async loadBranches() {
        try {
            const branches = await window.db.getBranches();
            this.branches = Array.isArray(branches) ? branches : [];
        } catch (err) {
            console.warn('Failed to load branches:', err);
            this.branches = [];
        }
        return this.branches;
    },

    populateBranchSelect(selectEl, selectedId = null) {
        if (!selectEl) return;
        if (this.branches.length === 0) {
            selectEl.innerHTML = '<option value="">No branches available</option>';
            return;
        }
        selectEl.innerHTML = this.branches.map(b =>
            `<option value="${b.id}">${b.branchName}</option>`
        ).join('');
        if (selectedId) {
            selectEl.value = selectedId;
        }
    },

    async renderCustomerBranches() {
        await this.loadBranches();
        const listEl = document.getElementById('customer-branches-list');
        const summaryEl = document.getElementById('customer-branches-summary');
        if (!listEl) return;

        if (this.branches.length === 0) {
            listEl.innerHTML = '<p style="color:var(--text-light); grid-column: 1/-1;">No branches are available yet. Please check back later.</p>';
            if (summaryEl) summaryEl.textContent = 'No delivery branches available at the moment.';
            return;
        }

        if (summaryEl) {
            summaryEl.textContent = `${this.branches.length} branch(es) available for booking and subscriptions.`;
        }

        listEl.innerHTML = this.branches.map(b => `
            <div class="branch-card">
                <h4>${b.branchName}</h4>
                <p>${b.address || 'Address not set'}</p>
                <p>${b.contact || ''}</p>
                <span class="branch-badge">Available for delivery</span>
            </div>
        `).join('');
    },

    async renderCustomerDashboard() {
        await this.renderCustomerBranches();
        const reservations = await window.db.getReservations(this.currentUser.id);

        const active = reservations.filter(r => ['Pending', 'Scheduled', 'Out for Delivery'].includes(r.status));
        const activeCount = document.getElementById('cust-active-count');
        const totalCount = document.getElementById('cust-total-count');
        if (activeCount) activeCount.textContent = active.length;
        if (totalCount) totalCount.textContent = reservations.length;

        const tbody = document.getElementById('customer-reservations');
        if (tbody) {
            tbody.innerHTML = '';
            if (reservations.length === 0) {
                tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;">No reservations found.</td></tr>`;
            } else {
                const rawTimeSlots = await window.db.getTimeSlots();
                const timeSlots = rawTimeSlots.reduce((acc, curr) => { acc[curr.id] = curr.label; return acc; }, {});
                const feedbacks = await window.db.getFeedbacks();
                const userFeedbacks = feedbacks.filter(f => parseInt(f.customerId) === parseInt(this.currentUser.id)).map(f => parseInt(f.reservationId));

                reservations.forEach(r => {
                    const tr = document.createElement('tr');
                    const canCancel = r.status === 'Pending' || r.status === 'Scheduled';
                    const isDelivered = r.status === 'Delivered';
                    const hasFeedback = userFeedbacks.includes(parseInt(r.id));

                    let actionHtml = '-';
                    if (canCancel) {
                        actionHtml = `<button class="btn-secondary btn-small" onclick="app.cancelReservation(${r.id})">Cancel</button>`;
                    } else if (isDelivered && !hasFeedback && r.assignedDriver) {
                        actionHtml = `<button class="btn-primary btn-small" onclick="app.showFeedbackModal(${r.id}, ${r.branchId || null}, '${r.assignedDriver}')">Rate Driver</button>`;
                    } else if (isDelivered && hasFeedback) {
                        actionHtml = `<span style="color:#22c55e; font-size:0.8rem">✓ Rated</span>`;
                    }

                    tr.innerHTML = `
                        <td><strong>${r.referenceNumber}</strong></td>
                        <td>${r.deliveryDate}</td>
                        <td>${timeSlots[r.timeSlotId]}</td>
                        <td>${r.quantity}x ${r.containerSize}</td>
                        <td>${this.formatOrderTotal(r)}</td>
                        <td><span style="color:var(--primary); font-weight:500;">${r.branchName || 'Main'}</span></td>
                        <td>${r.assignedDriver ? r.assignedDriver : '<span style="color:#94a3b8">-</span>'}</td>
                        <td>${this.getStatusBadge(r.status)}</td>
                        <td>${actionHtml}</td>
                    `;
                    tbody.appendChild(tr);
                });
            }
        }

        await this.renderCustomerSubscriptions();

        const notifs = await window.db.getNotifications(this.currentUser.id);
        const unread = notifs.filter(n => parseInt(n.isRead) === 0);
        const hasNewBranchNotice = unread.some(n => {
            const msg = n.message || '';
            return msg.includes('New delivery branch') || msg.includes('branch updated');
        });
        unread.forEach(n => {
            this.showToast(n.message, n.type);
        });
        if (unread.length > 0) {
            await window.db.markNotificationsRead(this.currentUser.id);
        }
        if (hasNewBranchNotice) {
            await this.renderCustomerBranches();
        }

        const lat = parseFloat(this.currentUser.lat);
        const lng = parseFloat(this.currentUser.lng);
        const infoEl = document.getElementById('nearest-branch-info');

        if (!isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0) {
            try {
                const nearest = await window.db.getNearestBranch(lat, lng);
                if (nearest && !nearest.error) {
                    if (infoEl) infoEl.textContent = `Your nearest branch is ${nearest.branchName} (${nearest.distanceKm} km away).`;
                    await this.initDashboardMap('customer-map', nearest);
                } else {
                    if (infoEl) infoEl.textContent = 'No branches found nearby.';
                    await this.initDashboardMap('customer-map');
                }
            } catch (err) {
                if (infoEl) infoEl.textContent = 'Map unavailable.';
                console.warn('getNearestBranch failed:', err);
            }
        } else {
            if (infoEl) infoEl.innerHTML = '<span style="color:#f59e0b">⚠ Set your address via "Update Location" to see your nearest branch.</span>';
            await this.initDashboardMap('customer-map');
        }

        await this.renderCustomerStock();
    },

    async showBookingModal() {
        const timeSelect = document.getElementById('book-time');
        const rawTimeSlots = await window.db.getTimeSlots();
        if (timeSelect) timeSelect.innerHTML = rawTimeSlots.map(t => `<option value="${t.id}">${t.label}</option>`).join('');
        
        const addressEl = document.getElementById('book-address');
        if (addressEl) addressEl.value = this.currentUser.address;

        await this.loadBranches();
        const branchSelect = document.getElementById('book-branch');
        this.populateBranchSelect(branchSelect);

        if (this.branches.length === 0) {
            this.showToast('No branches available for booking yet.', 'warning');
        } else {
            const nearest = await window.db.getNearestBranch(this.currentUser.lat, this.currentUser.lng);
            if (nearest && nearest.id && branchSelect) {
                branchSelect.value = nearest.id;
            }
        }

        const promoEl = document.getElementById('book-promo');
        const promoMsgEl = document.getElementById('promo-message');
        if (promoEl) promoEl.value = '';
        if (promoMsgEl) promoMsgEl.innerHTML = '';
        
        this.appliedPromo = null;
        await this.updateBookingPriceSummary();
        await this.updateBookingStock();
        
        const modal = document.getElementById('modal-booking');
        if (modal) modal.classList.add('active');
    },

    async updateBookingStock() {
        const panel  = document.getElementById('booking-stock-panel');
        const icon   = document.getElementById('booking-stock-icon');
        const label  = document.getElementById('booking-stock-label');
        const badge  = document.getElementById('booking-stock-badge');
        if (!panel || !label || !badge) return;

        const branchId     = parseInt(document.getElementById('book-branch')?.value);
        const containerType = document.getElementById('book-container')?.value || '5-Gallon Round';
        const qty          = parseInt(document.getElementById('book-qty')?.value) || 1;

        if (!branchId) {
            icon.textContent  = '📦';
            label.textContent = 'Select a branch to see availability';
            label.style.color = '#94a3b8';
            badge.textContent = '';
            badge.style.background = 'rgba(148,163,184,0.15)';
            badge.style.color      = '#94a3b8';
            panel.style.background = 'rgba(255,255,255,0.04)';
            panel.style.borderColor = 'rgba(255,255,255,0.1)';
            return;
        }

        const inventory = await window.db.getInventory(branchId);
        const item = (inventory || []).find(i => i.containerType === containerType);
        const stock = item ? parseInt(item.stockLevel) : null;
        const minAlert = item ? parseInt(item.minStockAlert) : 10;

        if (stock === null) {
            icon.textContent  = '❓';
            label.textContent = `No stock record for ${containerType} at this branch`;
            label.style.color = '#94a3b8';
            badge.textContent = 'Unknown';
            badge.style.background = 'rgba(148,163,184,0.15)';
            badge.style.color      = '#94a3b8';
            panel.style.background = 'rgba(255,255,255,0.04)';
            panel.style.borderColor = 'rgba(255,255,255,0.1)';
            return;
        }

        const outOfStock = stock <= 0;
        const low        = stock <= minAlert;
        const notEnough  = qty > stock;

        let color, bg, borderColor, badgeText, iconChar, labelText;

        if (outOfStock) {
            color = '#ef4444'; bg = 'rgba(239,68,68,0.08)'; borderColor = 'rgba(239,68,68,0.3)';
            iconChar = '🔴'; badgeText = 'Out of Stock';
            labelText = `${containerType} — currently out of stock at this branch`;
        } else if (notEnough) {
            color = '#f59e0b'; bg = 'rgba(245,158,11,0.08)'; borderColor = 'rgba(245,158,11,0.3)';
            iconChar = '⚠️'; badgeText = `Only ${stock} left`;
            labelText = `You requested ${qty} but only ${stock} unit(s) are available`;
        } else if (low) {
            color = '#f59e0b'; bg = 'rgba(245,158,11,0.08)'; borderColor = 'rgba(245,158,11,0.3)';
            iconChar = '🟡'; badgeText = 'Low Stock';
            labelText = `${stock} unit(s) of ${containerType} available — stock is running low`;
        } else {
            color = '#22c55e'; bg = 'rgba(34,197,94,0.08)'; borderColor = 'rgba(34,197,94,0.3)';
            iconChar = '🟢'; badgeText = 'In Stock';
            labelText = `${stock} unit(s) of ${containerType} available`;
        }

        icon.textContent  = iconChar;
        label.textContent = labelText;
        label.style.color = color;
        badge.textContent = badgeText;
        badge.style.background = bg;
        badge.style.color      = color;
        panel.style.background = bg;
        panel.style.borderColor = borderColor;
    },

    async handleBooking(e) {
        e.preventDefault();
        const date = document.getElementById('book-date').value;
        const timeSlotId = parseInt(document.getElementById('book-time').value);

        const available = await window.db.checkSlotAvailability(date, timeSlotId);
        if (!available) {
            this.showToast('This time slot is fully booked. Please select another.', 'error');
            return;
        }

        const branchSelect = document.getElementById('book-branch');
        const selectedBranchId = parseInt(branchSelect.value);
        if (!selectedBranchId) {
            this.showToast('Please select a branch.', 'error');
            return;
        }
        await this.loadBranches();
        const selectedBranch = this.branches.find(b => parseInt(b.id) === selectedBranchId);

        const reservation = {
            customerId: this.currentUser.id,
            customerName: this.currentUser.name,
            customerContact: this.currentUser.contact,
            deliveryDate: date,
            timeSlotId: timeSlotId,
            containerSize: document.getElementById('book-container').value,
            quantity: parseInt(document.getElementById('book-qty').value),
            address: document.getElementById('book-address').value,
            instructions: document.getElementById('book-instructions').value,
            branchId: selectedBranchId,
            branchName: selectedBranch ? selectedBranch.branchName : 'Main',
            promoCode: this.appliedPromo ? this.appliedPromo.code : null
        };

        const res = await window.db.createReservation(reservation);

        if (res.error) {
            this.showToast(res.error, 'error');
            return;
        }

        const totalMsg = res.totalPrice != null ? ` Total: ${this.formatCurrency(res.totalPrice)}.` : '';
        // Customer notification is handled by DB trigger (trg_after_reservation_insert)
        if (selectedBranchId) {
            await window.db.createNotification(
                selectedBranchId,
                `New order ${res.referenceNumber} from ${this.currentUser.name} — ${res.quantity}x ${res.containerSize}.${totalMsg}`,
                'info'
            );
        }
        this.showToast(`Reservation created!${totalMsg}`, 'success');
        this.appliedPromo = null;

        this.closeModal('modal-booking');
        await this.route();
    },

    async cancelReservation(id) {
        if (confirm('Are you sure you want to cancel this reservation?')) {
            try {
                await window.db.updateReservationStatus(id, 'Cancelled');
                this.showToast('Reservation cancelled', 'warning');
                await this.route();
            } catch (err) {
                console.error('Cancel reservation error:', err);
                this.showToast('Failed to cancel reservation. Please try again.', 'error');
            }
        }
    },

    async renderCustomerSubscriptions() {
        const subscriptions = await window.db.getSubscriptions(this.currentUser.id);
        const rawTimeSlots = await window.db.getTimeSlots();
        const timeSlots = rawTimeSlots.reduce((acc, curr) => { acc[curr.id] = curr.label; return acc; }, {});
        const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

        const tbody = document.getElementById('customer-subscriptions');
        if (!tbody) return;
        tbody.innerHTML = '';
        if (subscriptions.length === 0) {
            tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;">No active subscriptions.</td></tr>`;
            return;
        }

        subscriptions.forEach(s => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>Every ${days[s.dayOfWeek]}</td>
                <td>${timeSlots[s.timeSlotId]}</td>
                <td>${s.quantity}x ${s.containerSize}</td>
                <td>${parseInt(s.active) ? '<span class="badge badge-success">Active</span>' : '<span class="badge badge-cancelled">Paused</span>'}</td>
                <td>
                    <button class="btn-secondary btn-small" onclick="app.toggleSubscription(${s.id}, ${parseInt(s.active) ? 0 : 1})">
                        ${parseInt(s.active) ? 'Pause' : 'Resume'}
                    </button>
                </td>
            `;
            tbody.appendChild(tr);
        });
    },

    async showSubscriptionModal() {
        const timeSelect = document.getElementById('sub-time');
        const rawTimeSlots = await window.db.getTimeSlots();
        if (timeSelect) timeSelect.innerHTML = rawTimeSlots.map(t => `<option value="${t.id}">${t.label}</option>`).join('');
        
        const addressEl = document.getElementById('sub-address');
        if (addressEl) addressEl.value = this.currentUser.address;

        await this.loadBranches();
        const branchSelect = document.getElementById('sub-branch');
        this.populateBranchSelect(branchSelect);

        if (this.branches.length === 0) {
            this.showToast('No branches available for subscriptions yet.', 'warning');
        } else {
            const nearest = await window.db.getNearestBranch(this.currentUser.lat, this.currentUser.lng);
            if (nearest && nearest.id && branchSelect) branchSelect.value = nearest.id;
        }

        this.updateSubscriptionPriceSummary();
        const modal = document.getElementById('modal-subscription');
        if (modal) modal.classList.add('active');
    },

    async handleSubscription(e) {
        e.preventDefault();
        const btn = e.submitter || e.target.querySelector('button[type="submit"]');
        const originalText = btn ? btn.textContent : '';
        if (btn) { btn.disabled = true; btn.textContent = 'Creating...'; }

        try {
            const branchSelect = document.getElementById('sub-branch');

            const sub = {
                customerId: this.currentUser.id,
                branchId: parseInt(branchSelect.value),
                dayOfWeek: parseInt(document.getElementById('sub-day').value),
                timeSlotId: parseInt(document.getElementById('sub-time').value),
                containerSize: document.getElementById('sub-container').value,
                quantity: parseInt(document.getElementById('sub-qty').value),
                address: document.getElementById('sub-address').value,
                instructions: document.getElementById('sub-instructions').value
            };

            const res = await window.db.createSubscription(sub);
            if (res && res.error) {
                this.showToast('Failed to create subscription: ' + res.error, 'error');
                return;
            }
            this.showToast('Subscription created successfully!', 'success');
            this.closeModal('modal-subscription');
            await this.renderCustomerSubscriptions();
        } catch (err) {
            console.error('Subscription error:', err);
            this.showToast('Cannot connect to server. Make sure XAMPP is running.', 'error');
        } finally {
            if (btn) { btn.disabled = false; btn.textContent = originalText; }
        }
    },

    async toggleSubscription(id, active) {
        await window.db.toggleSubscription(id, active);
        this.showToast(active ? 'Subscription resumed' : 'Subscription paused', 'info');
        await this.renderCustomerSubscriptions();
    },

    showFeedbackModal(resId, branchId, driverName) {
        document.getElementById('feedback-res-id').value = resId;
        document.getElementById('feedback-branch-id').value = branchId;
        document.getElementById('feedback-driver-name').value = driverName;
        const modal = document.getElementById('modal-feedback');
        if (modal) modal.classList.add('active');
    },

    async handleFeedback(e) {
        e.preventDefault();
        const btn = e.submitter || e.target.querySelector('button[type="submit"]');
        const originalText = btn ? btn.textContent : '';
        if (btn) { btn.disabled = true; btn.textContent = 'Submitting...'; }

        try {
            const feedback = {
                reservationId: document.getElementById('feedback-res-id').value,
                customerId: this.currentUser.id,
                branchId: document.getElementById('feedback-branch-id').value || null,
                driverName: document.getElementById('feedback-driver-name').value,
                rating: parseInt(document.getElementById('feedback-rating').value),
                comments: document.getElementById('feedback-comments').value
            };
            const res = await window.db.createFeedback(feedback);
            if (res && res.error) {
                this.showToast('Failed to submit feedback: ' + res.error, 'error');
                return;
            }
            this.showToast('Thank you for your feedback!', 'success');
            this.closeModal('modal-feedback');
            await this.route();
        } catch (err) {
            console.error('Feedback error:', err);
            this.showToast('Cannot connect to server. Make sure XAMPP is running.', 'error');
        } finally {
            if (btn) { btn.disabled = false; btn.textContent = originalText; }
        }
    },

    async applyPromo() {
        const code = document.getElementById('book-promo').value.toUpperCase().trim();
        const msgDiv = document.getElementById('promo-message');
        if (!code) {
            this.appliedPromo = null;
            if (msgDiv) msgDiv.innerHTML = '<span style="color:var(--text-warning)">Please enter a code.</span>';
            await this.updateBookingPriceSummary();
            return;
        }

        const res = await window.db.applyPromotion(code);
        if (res.error) {
            this.appliedPromo = null;
            if (msgDiv) msgDiv.innerHTML = `<span style="color:var(--text-error)">${res.error}</span>`;
        } else {
            this.appliedPromo = res;
            const discountText = res.discountType === 'percentage' ? `${res.discountValue}% off` : `₱${res.discountValue} off`;
            if (msgDiv) msgDiv.innerHTML = `<span style="color:var(--text-success)">Promo applied: ${res.code} (${discountText})</span>`;
        }
        await this.updateBookingPriceSummary();
    },

    async renderCustomerStock() {
        const grid = document.getElementById('cust-stock-grid');
        if (!grid) return;

        let branchId = null;
        if (this.currentUser.lat && this.currentUser.lng) {
            const nearest = await window.db.getNearestBranch(this.currentUser.lat, this.currentUser.lng);
            if (nearest) branchId = nearest.id;
        }

        const inventory = await window.db.getInventory(branchId);
        if (!inventory || inventory.length === 0) {
            grid.innerHTML = `<p style="color:var(--text-light); font-size:0.9rem;">No stock information available yet.</p>`;
            return;
        }

        grid.innerHTML = '';
        inventory.forEach(item => {
            const stock = parseInt(item.stockLevel);
            const minAlert = parseInt(item.minStockAlert);
            const outOfStock = stock <= 0;
            const low = stock <= minAlert;
            const color = outOfStock ? '#ef4444' : low ? '#f59e0b' : '#22c55e';
            const label = outOfStock ? 'Out of Stock' : low ? 'Low Stock' : 'Available';
            const icon = outOfStock ? '🔴' : low ? '🟡' : '🟢';
            const card = document.createElement('div');
            card.style.cssText = 'background:rgba(255,255,255,0.05);border-radius:12px;padding:1.2rem;border:1px solid rgba(255,255,255,0.08);';
            card.innerHTML = `
                <div style="font-size:0.78rem;color:#94a3b8;margin-bottom:0.3rem;">${item.branchName || 'Branch'}</div>
                <div style="font-weight:600;margin-bottom:0.6rem;">${item.containerType}</div>
                <div style="font-size:2rem;font-weight:800;color:${color};">${stock}</div>
                <div style="font-size:0.78rem;color:#94a3b8;margin-bottom:0.5rem;">units in stock</div>
                <div style="display:inline-block;padding:0.25rem 0.6rem;border-radius:20px;background:${color}22;color:${color};font-size:0.78rem;font-weight:600;">${icon} ${label}</div>
            `;
            grid.appendChild(card);
        });
    }
});
