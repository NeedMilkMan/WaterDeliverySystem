// js/maps.js - Leaflet Map Orchestrations
Object.assign(App.prototype, {
    async renderSystemOwnerMap(map, bounds, blueIcon, redIcon) {
        await this.loadBranches();
        const summaryEl = document.getElementById('owner-map-summary');
        const allRes = await window.db.getReservations();
        const activeRes = allRes.filter(r => r.status !== 'Delivered' && r.status !== 'Cancelled');

        if (this.branches.length === 0) {
            if (summaryEl) {
                summaryEl.textContent = 'No branches on the map yet. Add a branch to see it here.';
            }
            map.setView([14.5995, 120.9842], 6);
            return;
        }

        const ordersByBranch = {};
        activeRes.forEach(r => {
            const bid = parseInt(r.branchId);
            if (!bid) return;
            ordersByBranch[bid] = (ordersByBranch[bid] || 0) + 1;
        });

        this.branches.forEach(b => {
            const lat = parseFloat(b.lat);
            const lng = parseFloat(b.lng);
            if (isNaN(lat) || isNaN(lng)) return;

            const orderCount = ordersByBranch[parseInt(b.id)] || 0;
            let popup = `<b>${b.branchName}</b><br>${b.address || 'No address'}<br>${b.contact || ''}`;
            if (orderCount > 0) {
                popup += `<br><span style="color:var(--primary);font-weight:600;">Active orders: ${orderCount}</span>`;
            } else {
                popup += `<br><span style="color:#94a3b8;">No active orders</span>`;
            }

            L.marker([lat, lng], { icon: blueIcon }).addTo(map).bindPopup(popup);
            bounds.push([lat, lng]);
        });

        const customerIds = [...new Set(activeRes.map(r => parseInt(r.customerId)))];
        if (customerIds.length > 0) {
            const allUsers = await window.db.getUsers();
            const customers = allUsers.filter(u => u.role === 'customer' && customerIds.includes(parseInt(u.id)));

            customers.forEach(c => {
                const lat = parseFloat(c.lat);
                const lng = parseFloat(c.lng);
                if (isNaN(lat) || isNaN(lng)) return;

                const userOrders = activeRes.filter(r => parseInt(r.customerId) === parseInt(c.id));
                const branchesInvolved = [...new Set(userOrders.map(r => r.branchName).filter(Boolean))];
                let popupText = `<b>${c.name}</b><br>Customer`;
                popupText += `<br><span style="color:var(--primary);font-weight:600;">Active orders: ${userOrders.length}</span>`;
                if (branchesInvolved.length > 0) {
                    popupText += `<br>Branches: ${branchesInvolved.join(', ')}`;
                }

                L.marker([lat, lng], { icon: redIcon }).addTo(map).bindPopup(popupText);
                bounds.push([lat, lng]);
            });
        }

        if (summaryEl) {
            const withOrders = Object.keys(ordersByBranch).length;
            summaryEl.textContent = `${this.branches.length} branch(es) on map` +
                (customerIds.length > 0 ? ` · ${customerIds.length} customer(s) with active deliveries` : '') +
                (withOrders > 0 ? ` · ${withOrders} branch(es) with active orders` : '');
        }
    },

    async renderBranchAdminMap(map, bounds, blueIcon, redIcon, cLat, cLng) {
        const branchReservations = await this.getBranchReservations();
        const activeRes = branchReservations.filter(r => r.status !== 'Delivered' && r.status !== 'Cancelled');
        const customerIds = [...new Set(activeRes.map(r => parseInt(r.customerId)))];

        if (customerIds.length === 0 && activeRes.length === 0) {
            const branchName = this.currentUser.branchName || 'your branch';
            L.marker([cLat, cLng], { icon: blueIcon }).addTo(map)
                .bindPopup(`<b>${branchName}</b><br>No active deliveries for this branch yet.`);
        } else {
            const allUsers = await window.db.getUsers();
            const customers = allUsers.filter(u => u.role === 'customer' && customerIds.includes(parseInt(u.id)));

            customers.forEach(c => {
                if (c.lat && c.lng) {
                    const userOrders = activeRes.filter(r => parseInt(r.customerId) === parseInt(c.id));
                    let popupText = `<b>${c.name}</b><br>Customer Location`;
                    if (userOrders.length > 0) {
                        popupText += `<br><span style="color:var(--primary);font-weight:600;">Active deliveries to ${this.currentUser.branchName || 'branch'}: ${userOrders.length}</span>`;
                    }

                    L.marker([parseFloat(c.lat), parseFloat(c.lng)], { icon: redIcon }).addTo(map)
                        .bindPopup(popupText);
                    bounds.push([parseFloat(c.lat), parseFloat(c.lng)]);
                }
            });
        }
    },

    async initDashboardMap(mapId, nearestBranch = null) {
        if (mapId === 'customer-map') {
            if (this.dashMap) { this.dashMap.remove(); this.dashMap = null; }
            this.dashMap = L.map(mapId);
        } else if (mapId === 'admin-map') {
            if (this.adminMap) { this.adminMap.remove(); this.adminMap = null; }
            this.adminMap = L.map(mapId);
        } else if (mapId === 'owner-map') {
            if (this.ownerMap) { this.ownerMap.remove(); this.ownerMap = null; }
            this.ownerMap = L.map(mapId);
        }

        const map = mapId === 'customer-map' ? this.dashMap : (mapId === 'admin-map' ? this.adminMap : this.ownerMap);
        if (!map) return;
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(map);

        const redIcon = new L.Icon({
            iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png',
            shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png',
            iconSize: [25, 41],
            iconAnchor: [12, 41],
            popupAnchor: [1, -34],
            shadowSize: [41, 41]
        });

        const blueIcon = new L.Icon({
            iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-blue.png',
            shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png',
            iconSize: [25, 41],
            iconAnchor: [12, 41],
            popupAnchor: [1, -34],
            shadowSize: [41, 41]
        });

        const bounds = [];
        const cLat = parseFloat(this.currentUser.lat) || 14.5995;
        const cLng = parseFloat(this.currentUser.lng) || 120.9842;

        const isCustomer = this.currentUser.role === 'customer';
        const isSystemOwnerMap = mapId === 'owner-map';
        if (!isSystemOwnerMap) {
            L.marker([cLat, cLng], { icon: isCustomer ? redIcon : blueIcon }).addTo(map)
                .bindPopup(`<b>${this.currentUser.name}</b><br>${this.currentUser.address || ''}`);
            bounds.push([cLat, cLng]);
        }

        if (this.currentUser.role === 'customer') {
            await this.loadBranches();
            this.branches.forEach(b => {
                if (b.lat && b.lng) {
                    const isNearest = nearestBranch && parseInt(b.id) === parseInt(nearestBranch.id);
                    const popupText = `<b>${b.branchName}</b><br>${isNearest ? '<b>Nearest Branch</b>' : 'Branch'}`;
                    L.marker([parseFloat(b.lat), parseFloat(b.lng)], { icon: blueIcon }).addTo(map)
                        .bindPopup(popupText);
                    bounds.push([parseFloat(b.lat), parseFloat(b.lng)]);
                }
            });

            if (nearestBranch && this.currentUser.lat && this.currentUser.lng) {
                L.polyline([[cLat, cLng], [parseFloat(nearestBranch.lat), parseFloat(nearestBranch.lng)]], { color: 'blue' }).addTo(map);
            }
        } else if (mapId === 'owner-map') {
            await this.renderSystemOwnerMap(map, bounds, blueIcon, redIcon);
        } else if (mapId === 'admin-map') {
            await this.renderBranchAdminMap(map, bounds, blueIcon, redIcon, cLat, cLng);
        }

        if (bounds.length > 1) {
            map.fitBounds(bounds, { padding: [50, 50] });
        } else {
            map.setView([cLat, cLng], 12);
        }

        setTimeout(() => {
            if (map) map.invalidateSize();
        }, 250);
    }
});
