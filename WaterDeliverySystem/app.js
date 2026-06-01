// app.js - Main Application Logic Core

class App {
    constructor() {
        this.currentUser = null;
        this.authRole = 'customer';
        this.regMap = null;
        this.dashMap = null;      // customer map
        this.adminMap = null;     // admin map
        this.ownerMap = null;     // owner map
        this.profileMap = null;
        this.prices = {
            '5-Gallon Round': 80.00,
            '5-Gallon Slim': 75.00
        };
        this.appliedPromo = null;
        this.branches = [];
        this.init();
    }

    async init() {
        // Check if user is logged in
        const session = sessionStorage.getItem('currentUser');
        if (session) {
            this.currentUser = JSON.parse(session);
        }

        // Dynamically load HTML templates
        await this.loadTemplates();

        await this.loadPricing();
        this.setupEventListeners();
        this.updateAuthAddressLabels(this.authRole);
        this.updateNav();
        await this.route();
    }

    setupEventListeners() {
        // Forms
        document.getElementById('form-login').addEventListener('submit', (e) => this.handleLogin(e));
        document.getElementById('form-register').addEventListener('submit', (e) => this.handleRegister(e));
        document.getElementById('form-booking').addEventListener('submit', (e) => this.handleBooking(e));
        document.getElementById('form-status').addEventListener('submit', (e) => this.handleStatusUpdate(e));
        document.getElementById('form-profile').addEventListener('submit', (e) => this.handleProfileUpdate(e));
        document.getElementById('form-subscription').addEventListener('submit', (e) => this.handleSubscription(e));
        document.getElementById('form-feedback').addEventListener('submit', (e) => this.handleFeedback(e));
        document.getElementById('form-driver').addEventListener('submit', (e) => this.handleDriverSubmit(e));
        const formPromo = document.getElementById('form-promotion');
        if (formPromo) formPromo.addEventListener('submit', (e) => this.handlePromotionSubmit(e));
        const formInventory = document.getElementById('form-inventory');
        if (formInventory) formInventory.addEventListener('submit', (e) => this.handleInventorySubmit(e));
        const formBranch = document.getElementById('form-branch');
        if (formBranch) formBranch.addEventListener('submit', (e) => this.handleBranchSubmit(e));

        // Date picker restriction (min date is today)
        const dateInput = document.getElementById('book-date');
        if (dateInput) {
            const today = new Date().toISOString().split('T')[0];
            dateInput.setAttribute('min', today);
        }

        this.setupPricingListeners();
    }

    setupPricingListeners() {
        const bookContainer = document.getElementById('book-container');
        const bookQty = document.getElementById('book-qty');
        const bookPromo = document.getElementById('book-promo');
        const subContainer = document.getElementById('sub-container');
        const subQty = document.getElementById('sub-qty');

        if (bookContainer) {
            bookContainer.addEventListener('change', () => {
                this.appliedPromo = null;
                const msgDiv = document.getElementById('promo-message');
                if (msgDiv) msgDiv.innerHTML = '';
                this.updateBookingPriceSummary();
            });
        }
        if (bookQty) {
            bookQty.addEventListener('input', () => {
                this.updateBookingPriceSummary();
                this.updateBookingStock();
            });
        }
        if (bookPromo) {
            bookPromo.addEventListener('input', () => {
                if (!bookPromo.value.trim()) {
                    this.appliedPromo = null;
                    const msgDiv = document.getElementById('promo-message');
                    if (msgDiv) msgDiv.innerHTML = '';
                    this.updateBookingPriceSummary();
                }
            });
        }
        
        const bookBranch = document.getElementById('book-branch');
        if (bookBranch) {
            bookBranch.addEventListener('change', () => {
                this.updateBookingStock();
            });
        }

        if (subContainer) subContainer.addEventListener('change', () => this.updateSubscriptionPriceSummary());
        if (subQty) subQty.addEventListener('input', () => this.updateSubscriptionPriceSummary());
    }

    async loadPricing() {
        try {
            const res = await window.db.getPricing();
            if (res && res.prices) this.prices = res.prices;
        } catch (err) {
            console.warn('Could not load pricing from server, using defaults.', err);
        }
    }

    // --- Routing & Views ---
    async route() {
        document.querySelectorAll('.view').forEach(el => el.classList.remove('active'));

        if (!this.currentUser) {
            if (this.authRoleRequested) {
                document.getElementById('view-auth').classList.add('active');
                this.setAuthRole(this.authRoleRequested);
                this.authRoleRequested = null;
            } else {
                document.getElementById('view-landing').classList.add('active');
            }
        } else if (this.currentUser.role === 'owner') {
            document.getElementById('view-owner').classList.add('active');
            await this.renderOwnerDashboard();
        } else if (this.currentUser.role === 'admin') {
            document.getElementById('view-admin').classList.add('active');
            await this.renderAdminDashboard();
        } else {
            document.getElementById('view-customer').classList.add('active');
            await this.renderCustomerDashboard();
        }
    }

    showLandingView() {
        if (this.currentUser) {
            this.authRoleRequested = null;
            this.route();
        } else {
            this.authRoleRequested = null;
            this.route();
            this.updateNav();
        }
    }

    showAuthView(role = 'customer') {
        this.authRoleRequested = role;
        this.route();
        this.updateNav();
    }
}

// Initialize App
window.addEventListener('DOMContentLoaded', () => {
    window.app = new App();
});
