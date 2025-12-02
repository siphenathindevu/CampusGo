const app = {
    state: {
        users: JSON.parse(localStorage.getItem('cg_users')) || [],
        drivers: JSON.parse(localStorage.getItem('cg_drivers')) || [],
        requests: JSON.parse(localStorage.getItem('cg_requests')) || [],
        currentUser: null,
        currentRole: null // 'user', 'driver', 'admin'
    },

    init() {
        this.render();
        // Auto-refresh user dashboard to update ETA timers
        setInterval(() => {
            if (this.state.currentRole === 'user') {
                this.renderUserRequests();
            }
        }, 30000); // Update every 30 seconds
    },

    save() {
        localStorage.setItem('cg_users', JSON.stringify(this.state.users));
        localStorage.setItem('cg_drivers', JSON.stringify(this.state.drivers));
        localStorage.setItem('cg_requests', JSON.stringify(this.state.requests));
        this.render();
    },

    // --- NAVIGATION & UI ---
    showLanding() {
        this.hideAllSections();
        document.getElementById('landing-view').classList.remove('hidden');
        document.getElementById('logout-btn').classList.add('hidden');
    },

    showAuth(role) {
        this.hideAllSections();
        document.getElementById('auth-view').classList.remove('hidden');
        document.getElementById('auth-title').innerText = role === 'admin' ? 'Admin Login' : `${role.charAt(0).toUpperCase() + role.slice(1)} Login`;
        document.getElementById('auth-form').dataset.role = role;

        // Show/Hide driver fields
        const driverFields = document.getElementById('driver-fields');
        if (role === 'driver') driverFields.classList.remove('hidden');
        else driverFields.classList.add('hidden');

        // Admin only has login, no signup
        const tabs = document.getElementById('auth-tabs');
        if (role === 'admin') tabs.classList.add('hidden');
        else tabs.classList.remove('hidden');

        this.toggleAuthMode('login'); // Default to login
    },

    toggleAuthMode(mode) {
        const form = document.getElementById('auth-form');
        form.dataset.mode = mode;
        const btn = form.querySelector('button[type="submit"]');
        btn.innerText = mode === 'login' ? 'Login' : 'Sign Up';
    },

    hideAllSections() {
        document.querySelectorAll('section').forEach(el => el.classList.add('hidden'));
    },

    logout() {
        this.state.currentUser = null;
        this.state.currentRole = null;
        this.showLanding();
    },

    // --- AUTHENTICATION ---
    handleAuth() {
        const form = document.getElementById('auth-form');
        const role = form.dataset.role;
        const mode = form.dataset.mode;
        const username = document.getElementById('username').value;
        const password = document.getElementById('password').value; // In real app, hash this!

        if (role === 'admin') {
            if (username === 'admin' && password === 'admin123') {
                this.state.currentRole = 'admin';
                this.state.currentUser = { username: 'Admin' };
                this.loadDashboard();
            } else {
                alert('Invalid Admin Credentials');
            }
            return;
        }

        const collection = role === 'driver' ? this.state.drivers : this.state.users;

        if (mode === 'signup') {
            if (collection.find(u => u.username === username)) {
                alert('Username already exists');
                return;
            }
            const newUser = {
                id: Date.now(),
                username,
                password,
                joinedDate: new Date().toISOString()
            };

            if (role === 'driver') {
                newUser.vehicle = document.getElementById('vehicle-type').value;
                newUser.earnings = 0;
                // Subscription Logic: 1 month free trial
                const nextMonth = new Date();
                nextMonth.setMonth(nextMonth.getMonth() + 1);
                newUser.subscriptionExpiry = nextMonth.toISOString();
            }

            collection.push(newUser);
            this.save();
            alert('Account created! Please login.');
            this.toggleAuthMode('login');
        } else {
            const user = collection.find(u => u.username === username && u.password === password);
            if (user) {
                this.state.currentUser = user;
                this.state.currentRole = role;
                this.loadDashboard();
            } else {
                alert('Invalid credentials');
            }
        }
    },

    loadDashboard() {
        this.hideAllSections();
        document.getElementById('logout-btn').classList.remove('hidden');

        if (this.state.currentRole === 'user') {
            document.getElementById('user-dashboard').classList.remove('hidden');
            document.getElementById('user-name-display').innerText = this.state.currentUser.username;
            this.renderUserRequests();
            this.renderHistory('user');
        } else if (this.state.currentRole === 'driver') {
            document.getElementById('driver-dashboard').classList.remove('hidden');
            this.checkSubscription();
            this.renderDriverFeed();
            this.renderHistory('driver');
        } else if (this.state.currentRole === 'admin') {
            document.getElementById('admin-dashboard').classList.remove('hidden');
            this.renderAdminView();
        }
    },

    // --- DRIVER LOGIC ---
    checkSubscription() {
        const driver = this.state.currentUser;
        const now = new Date();
        const expiry = new Date(driver.subscriptionExpiry);
        const statusEl = document.getElementById('sub-status');

        if (now < expiry) {
            const daysLeft = Math.ceil((expiry - now) / (1000 * 60 * 60 * 24));
            statusEl.innerText = `Free Trial: ${daysLeft} days left`;
            statusEl.style.background = 'rgba(0, 245, 212, 0.2)';
        } else {
            statusEl.innerText = 'Subscription Expired. Pay R100.';
            statusEl.style.background = 'rgba(255, 99, 132, 0.2)';
            statusEl.style.color = '#ff6384';
            // In a real app, we'd block access here until payment
        }
        document.getElementById('driver-earnings').innerText = driver.earnings;
    },

    renderDriverFeed() {
        const feed = document.getElementById('driver-feed');
        // Show Pending AND Accepted requests for the driver
        const relevantRequests = this.state.requests.filter(r =>
            r.status === 'pending' || (r.status === 'accepted' && r.driverId === this.state.currentUser.id)
        );

        if (relevantRequests.length === 0) {
            feed.innerHTML = '<p style="color: var(--text-muted);">No active requests.</p>';
            return;
        }

        feed.innerHTML = relevantRequests.map(req => {
            let actionButtons = '';
            if (req.status === 'pending') {
                actionButtons = `
                    <button class="btn btn-primary" style="padding: 8px 16px; font-size: 0.9rem;" onclick="app.acceptRequest(${req.id})">Accept</button>
                    <button class="btn btn-secondary" style="padding: 8px 16px; font-size: 0.9rem;" onclick="app.rejectRequest(${req.id})">Reject</button>
                `;
            } else {
                actionButtons = `
                    <button class="btn btn-primary" style="padding: 8px 16px; font-size: 0.9rem; background: var(--secondary-color); color: #000;" onclick="app.completeRequest(${req.id})">Complete Trip</button>
                `;
            }

            const descHtml = req.type === 'delivery' ? `<p style="font-style: italic; color: #ddd; margin-bottom: 0.5rem;">Item: ${req.description}</p>` : '';

            return `
            <div class="glass-card" style="margin-bottom: 1rem; padding: 1rem;">
                <div style="display: flex; justify-content: space-between;">
                    <h4>${req.type.toUpperCase()} <span style="font-size: 0.8rem; font-weight: normal; color: var(--text-muted);">(${req.payment})</span></h4>
                    <span class="badge badge-user">R${req.price}</span>
                </div>
                ${descHtml}
                <p>From: ${req.pickup}</p>
                <p>To: ${req.dropoff}</p>
                <div style="margin-top: 1rem; display: flex; gap: 0.5rem;">
                    ${actionButtons}
                </div>
            </div>
        `}).join('');
    },

    acceptRequest(id) {
        const req = this.state.requests.find(r => r.id === id);
        if (req) {
            req.status = 'accepted';
            req.driverId = this.state.currentUser.id;
            req.driverName = this.state.currentUser.username;

            // SIMULATE ETA
            // Random distance between 1 and 10 km
            const distance = (Math.random() * 9 + 1).toFixed(1);
            // Assume speed of 40km/h -> time = distance / speed * 60
            const minutes = Math.ceil((distance / 40) * 60);

            req.eta = {
                distance: distance,
                minutes: minutes,
                startTime: Date.now()
            };

            this.save();
            this.renderDriverFeed(); // Refresh feed
            alert(`Request Accepted! You are ${distance}km away (${minutes} mins).`);
        }
    },

    rejectRequest(id) {
        // In a real app, we might hide this specific request for this driver
        // For now, we'll just leave it as pending but alert
        alert('Request skipped.');
    },

    // --- USER LOGIC ---
    toggleRequestType() {
        const type = document.getElementById('req-type').value;
        const descGroup = document.getElementById('delivery-desc-group');
        if (type === 'delivery') {
            descGroup.classList.remove('hidden');
        } else {
            descGroup.classList.add('hidden');
        }
    },

    createRequest() {
        const type = document.getElementById('req-type').value;
        const pickup = document.getElementById('req-pickup').value;
        const dropoff = document.getElementById('req-dropoff').value;
        const payment = document.getElementById('req-payment').value;
        let description = '';

        if (type === 'delivery') {
            description = document.getElementById('req-desc').value;
            if (!description) {
                alert('Please describe the item for delivery.');
                return;
            }
        }

        if (!pickup || !dropoff) {
            alert('Please fill in all fields');
            return;
        }

        const newReq = {
            id: Date.now(),
            userId: this.state.currentUser.id,
            type,
            description,
            pickup,
            dropoff,
            payment,
            status: 'pending', // pending, accepted, completed
            price: Math.floor(Math.random() * 50) + 20, // Random price R20-R70
            timestamp: new Date().toISOString()
        };

        this.state.requests.push(newReq);
        this.save();
        document.getElementById('req-pickup').value = '';
        document.getElementById('req-dropoff').value = '';
        if (document.getElementById('req-desc')) document.getElementById('req-desc').value = '';
        this.renderUserRequests();
    },

    renderUserRequests() {
        const list = document.getElementById('user-requests-list');
        const myRequests = this.state.requests.filter(r => r.userId === this.state.currentUser.id);

        if (myRequests.length === 0) {
            list.innerHTML = '<p style="color: var(--text-muted);">No active requests.</p>';
            return;
        }

        list.innerHTML = myRequests.map(req => {
            let statusHtml = '';
            if (req.status === 'pending') {
                statusHtml = '<span class="badge" style="background: yellow; color: black;">Waiting for Driver...</span>';
            } else if (req.status === 'accepted') {
                // Calculate remaining time
                const elapsedMins = Math.floor((Date.now() - req.eta.startTime) / 60000);
                let minsLeft = req.eta.minutes - elapsedMins;
                if (minsLeft < 0) minsLeft = 0;

                statusHtml = `
                    <div style="margin-top: 0.5rem; background: rgba(108, 99, 255, 0.1); padding: 0.5rem; border-radius: 8px;">
                        <p style="color: var(--secondary-color); font-weight: bold;">Driver: ${req.driverName}</p>
                        <p><i class="fa-solid fa-clock"></i> <strong>${minsLeft} mins</strong> away</p>
                        <p><i class="fa-solid fa-location-arrow"></i> ${req.eta.distance} km</p>
                    </div>
                `;
            }

            const descHtml = req.type === 'delivery' ? `<p style="font-style: italic; color: #ddd;">Item: ${req.description}</p>` : '';

            return `
                <div class="glass-card" style="margin-bottom: 1rem; padding: 1rem; border: 1px solid ${req.status === 'accepted' ? 'var(--secondary-color)' : 'var(--glass-border)'}">
                    <div style="display: flex; justify-content: space-between;">
                        <h4>${req.type.toUpperCase()} <span style="font-size: 0.8rem; font-weight: normal; color: var(--text-muted);">(${req.payment})</span></h4>
                        <span>R${req.price}</span>
                    </div>
                    ${descHtml}
                    <p style="font-size: 0.9rem; color: var(--text-muted);">${req.pickup} -> ${req.dropoff}</p>
                    ${statusHtml}
                </div>
            `;
        }).join('');
    },

    // --- HISTORY ---
    renderHistory(role) {
        const historyList = document.getElementById(`${role}-history-list`);
        if (!historyList) return;

        const myRequests = this.state.requests.filter(r => {
            if (role === 'user') return r.userId === this.state.currentUser.id && r.status === 'completed';
            if (role === 'driver') return r.driverId === this.state.currentUser.id && r.status === 'completed';
            return false;
        });

        if (myRequests.length === 0) {
            historyList.innerHTML = '<p style="color: var(--text-muted);">No completed trips.</p>';
            return;
        }

        historyList.innerHTML = myRequests.map(req => `
            <div class="glass-card" style="margin-bottom: 0.5rem; padding: 0.8rem; font-size: 0.9rem;">
                <div style="display: flex; justify-content: space-between;">
                    <strong>${req.type} (${req.payment})</strong>
                    <span style="color: var(--secondary-color);">R${req.price}</span>
                </div>
                ${req.type === 'delivery' ? `<p style="font-size: 0.8rem;">Item: ${req.description}</p>` : ''}
                <p style="color: var(--text-muted);">${req.pickup} -> ${req.dropoff}</p>
                <p style="font-size: 0.8rem; margin-top: 0.2rem;">${new Date(req.timestamp).toLocaleDateString()}</p>
            </div>
        `).join('');
    },

    completeRequest(id) {
        const req = this.state.requests.find(r => r.id === id);
        if (req) {
            req.status = 'completed';
            // Add earnings to driver
            const driver = this.state.drivers.find(d => d.id === req.driverId);
            if (driver) {
                driver.earnings += req.price;
            }
            this.save();
            this.renderDriverFeed();
            this.renderHistory('driver');
            alert('Trip completed!');
        }
    },

    // --- ADMIN LOGIC ---
    renderAdminView() {
        const usersList = document.getElementById('admin-users-list');
        const driversList = document.getElementById('admin-drivers-list');

        usersList.innerHTML = this.state.users.map(u => `
            <div style="padding: 0.5rem; border-bottom: 1px solid var(--glass-border); display: flex; justify-content: space-between; align-items: center;">
                <span>${u.username}</span>
                <button class="btn btn-secondary" style="padding: 2px 8px; font-size: 0.8rem; background: rgba(255, 99, 132, 0.2); color: #ff6384; border: none;" onclick="app.deleteUser('users', ${u.id})">Delete</button>
            </div>
        `).join('');

        driversList.innerHTML = this.state.drivers.map(d => `
            <div style="padding: 0.5rem; border-bottom: 1px solid var(--glass-border); display: flex; justify-content: space-between; align-items: center;">
                <span>${d.username} (${d.vehicle})</span>
                <button class="btn btn-secondary" style="padding: 2px 8px; font-size: 0.8rem; background: rgba(255, 99, 132, 0.2); color: #ff6384; border: none;" onclick="app.deleteUser('drivers', ${d.id})">Delete</button>
            </div>
        `).join('');
    },

    deleteUser(collectionName, id) {
        if (!confirm('Are you sure?')) return;
        this.state[collectionName] = this.state[collectionName].filter(u => u.id !== id);
        this.save();
        this.renderAdminView();
    },

    render() {
        // Initial render logic if needed
    }
};

// Initialize
app.init();
