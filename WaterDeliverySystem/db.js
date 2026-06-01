// db.js - Database API using fetch to connect to PHP Backend

class Database {
    constructor() {
        this.apiUrl = 'api.php';
    }

    async get(action, params = {}) {
        const url = new URL(this.apiUrl, window.location.href);
        url.searchParams.append('action', action);
        for (let key in params) {
            url.searchParams.append(key, params[key]);
        }
        const res = await fetch(url);
        return await res.json();
    }

    async post(action, data = {}) {
        const url = new URL(this.apiUrl, window.location.href);
        url.searchParams.append('action', action);
        const res = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(data)
        });
        return await res.json();
    }

    // --- Users ---
    async getUserByEmail(email) {
        return await this.get('getUserByEmail', { email });
    }

    async createUser(user) {
        return await this.post('createUser', user);
    }

    async getUsers() {
        return await this.get('getUsers');
    }

    async updateUserRole(id, role) {
        return await this.post('updateUserRole', { id, role });
    }

    async updateUserLocation(id, address, lat, lng, branchName = null) {
        return await this.post('updateUserLocation', { id, address, lat, lng, branchName });
    }

    async deleteUser(id) {
        return await this.post('deleteUser', { id });
    }

    // --- Reservations ---
    async getReservations(userId = null, branchId = null) {
        const params = {};
        if (userId) params.userId = userId;
        else if (branchId) params.branchId = branchId;
        return await this.get('getReservations', params);
    }

    async createReservation(reservation) {
        return await this.post('createReservation', reservation);
    }

    async updateReservationStatus(id, status, assignedDriver = undefined) {
        const payload = { id, status };
        if (assignedDriver !== undefined) {
            payload.assignedDriver = assignedDriver;
        }
        return await this.post('updateReservationStatus', payload);
    }

    // --- Logistics (Drivers & Map) ---
    async getDrivers(branchId = null) {
        return await this.get('getDrivers', branchId ? { branchId } : {});
    }

    async createDriver(driver) {
        return await this.post('createDriver', driver);
    }

    async deleteDriver(id) {
        return await this.post('deleteDriver', { id });
    }

    async updateDriverStatus(id, status) {
        return await this.post('updateDriverStatus', { id, status });
    }

    async getBranches() {
        return await this.get('getBranches');
    }

    async createBranch(branch) {
        return await this.post('createBranch', branch);
    }

    async getNearestBranch(lat, lng) {
        return await this.get('getNearestBranch', { lat, lng });
    }

    // --- Time Slots ---
    async getTimeSlots() {
        return await this.get('getTimeSlots');
    }

    async checkSlotAvailability(date, slotId) {
        const res = await this.get('checkSlotAvailability', { date, slotId });
        return res.available;
    }

    // --- Notifications ---
    async createNotification(userId, message, type = 'info') {
        return await this.post('createNotification', { userId, message, type });
    }

    async getNotifications(userId) {
        return await this.get('getNotifications', { userId });
    }

    async markNotificationsRead(userId) {
        return await this.post('markNotificationsRead', { userId });
    }

    // --- Subscriptions ---
    async createSubscription(subscription) {
        return await this.post('createSubscription', subscription);
    }

    async getSubscriptions(userId = null) {
        return await this.get('getSubscriptions', userId ? { userId } : {});
    }

    async toggleSubscription(id, active) {
        return await this.post('toggleSubscription', { id, active: active ? 1 : 0 });
    }

    async processSubscriptions() {
        return await this.post('processSubscriptions');
    }

    // --- Feedbacks ---
    async createFeedback(feedback) {
        return await this.post('createFeedback', feedback);
    }

    async getFeedbacks() {
        return await this.get('getFeedbacks');
    }

    // --- Promotions ---
    async getPromotions() {
        return await this.get('getPromotions');
    }

    async createPromotion(promo) {
        return await this.post('createPromotion', promo);
    }

    async applyPromotion(code) {
        return await this.get('applyPromotion', { code });
    }

    async getPricing() {
        return await this.get('getPricing');
    }

    async previewOrderPrice(containerSize, quantity, promoCode = null) {
        const params = { containerSize, quantity };
        if (promoCode) params.promoCode = promoCode;
        return await this.get('previewOrderPrice', params);
    }

    // --- Inventory Management ---
    async getInventory(branchId = null) {
        return await this.get('getInventory', branchId ? { branchId } : {});
    }

    async updateInventory(data) {
        return await this.post('updateInventory', data);
    }

    async deleteInventory(id) {
        return await this.post('deleteInventory', { id });
    }
}

window.db = new Database();
