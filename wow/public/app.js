/* app.js - TaskMaster with LocalStorage fallback + API (MySQL) backend support.
   Auth/data are now handled via API when available, and fallback to localStorage for demo/offline.
   API endpoints expected (see PHP example).
*/

(() => {
  // ---------- API LAYER for PHP ----------
  const API = {
    async register(username, password) {
      try {
        const res = await fetch('/wow/public/api.phpaction=register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password }),
          credentials: 'include'
        });
        return await res.json();
      } catch (err) { return { ok: false, message: 'API error' }; }
    },
    async login(username, password) {
      try {
        const res = await fetch('/wow/public/api.phpaction=login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password }),
          credentials: 'include'
        });
        return await res.json();
      } catch (err) { return { ok: false, message: 'API error' }; }
    },
    async logout() {
      try { await fetch('/api.php?action=logout', { method: 'POST', credentials: 'include' }); } catch {}
    },
    async getSubjects() {
      const res = await fetch('/api.php?action=get_subjects', { credentials: 'include' });
      if (!res.ok) throw new Error('Not logged in or API error');
      return await res.json();
    },
    async addSubject(title) {
      const res = await fetch('/api.php?action=add_subject', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title }),
        credentials: 'include'
      });
      return await res.json();
    },
    async updateSubject(id, title) {
      await fetch('/api.php?action=update_subject', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, title }),
        credentials: 'include'
      });
    },
    async deleteSubject(id) {
      await fetch('/api.php?action=delete_subject', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
        credentials: 'include'
      });
    },
    async addTask(subject_id, content) {
      const res = await fetch('/api.php?action=add_task', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject_id, content }),
        credentials: 'include'
      });
      return await res.json();
    },
    async updateTask(id, body) {
      await fetch('/api.php?action=update_task', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...body }),
        credentials: 'include'
      });
    },
    async deleteTask(id) {
      await fetch('/api.php?action=delete_task', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
        credentials: 'include'
      });
    }
  };

  // --------- AUTH LOGIC (localStorage + API fallback) ----------
  const Auth = (function() {
    const USERS_KEY = 'tm_users_v1';
    const CURRENT_KEY = 'tm_current_user';
    let apiUser = null;

    function _getUsers() {
      try {
        const raw = localStorage.getItem(USERS_KEY);
        return raw ? JSON.parse(raw) : {};
      } catch (e) {
        console.error('Failed to parse users', e);
        return {};
      }
    }
    function _saveUsers(users) {
      localStorage.setItem(USERS_KEY, JSON.stringify(users));
    }
    async function register(username, password) {
      try {
        const res = await API.register(username, password);
        if (res.ok) return { ok: true, api: true };
      } catch {}
      const users = _getUsers();
      if (!username || !password) return { ok: false, message: 'Missing fields' };
      if (users[username]) return { ok: false, message: 'User already exists' };
      users[username] = { password };
      _saveUsers(users);
      return { ok: true };
    }
    async function login(username, password) {
      try {
        const res = await API.login(username, password);
        if (res.ok) { apiUser = username; localStorage.setItem(CURRENT_KEY, username); return { ok: true, api: true }; }
        return { ok: false, message: res.message || 'API login failed' };
      } catch {}
      const users = _getUsers();
      if (!users[username]) return { ok: false, message: 'User not found' };
      if (users[username].password !== password) return { ok: false, message: 'Invalid password' };
      localStorage.setItem(CURRENT_KEY, username);
      return { ok: true };
    }
    async function logout() {
      try { await API.logout(); } catch {}
      apiUser = null;
      localStorage.removeItem(CURRENT_KEY);
    }
    function currentUser() {
      return localStorage.getItem(CURRENT_KEY);
    }
    function isAPI() { return !!apiUser; }
    function setAPIUser(username) { apiUser = username; }
    return { register, login, logout, currentUser, isAPI, setAPIUser };
  })();

  // --------- STORAGE (localStorage + API mode) ----------
  const Storage = (function() {
    const BASE_KEY = 'taskmaster_data_v1';
    function makeKey(user) {
      return `${BASE_KEY}::${user || 'anonymous'}`;
    }
    async function saveData(data, user) {
      if (Auth.isAPI()) {
        // All changes happen live via API calls elsewhere.
        return true;
      }
      try {
        localStorage.setItem(makeKey(user), JSON.stringify(data));
        return true;
      } catch (error) {
        console.error('Error saving data to localStorage:', error);
        return false;
      }
    }
    async function getData(user) {
      if (Auth.isAPI()) {
        try {
          const subjects = await API.getSubjects();
          return subjects.map(sub => ({
            id: 'subject-' + sub.id,
            _apiId: sub.id,
            title: sub.title,
            tasks: (sub.tasks || []).map(t => ({
              id: 'task-' + t.id,
              _apiId: t.id,
              content: t.content,
              completed: !!t.completed
            }))
          }));
        } catch (e) {
          showToast('Failed to load from API, switching to offline mode.');
          Auth.setAPIUser(null);
        }
      }
      try {
        const data = localStorage.getItem(makeKey(user));
        return data ? JSON.parse(data) : null;
      } catch (error) {
        console.error('Error retrieving data from localStorage:', error);
        return null;
      }
    }
    async function clearData(user) {
      if (!Auth.isAPI()) {
        try {
          localStorage.removeItem(makeKey(user));
          return true;
        } catch (error) {
          console.error('Error clearing data from localStorage:', error);
          return false;
        }
      }
      return true;
    }
    function exportData(user) {
      const data = getData(user);
      if (!data) return false;
      const dataStr = JSON.stringify(data, null, 2);
      const blob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `taskmaster_backup_${user || 'user'}_${new Date().toISOString().slice(0,10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      return true;
    }
    function importData(file, user) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
          try {
            const parsed = JSON.parse(e.target.result);
            if (!Array.isArray(parsed)) throw new Error('Invalid data format');
            saveData(parsed, user);
            resolve(true);
          } catch (err) {
            reject(err);
          }
        };
        reader.onerror = () => reject(new Error('Read error'));
        reader.readAsText(file);
      });
    }
    return { saveData, getData, clearData, exportData, importData };
  })();

  // (DRAG & DROP, APP UI/Logic, and the rest remain unchanged...)
  // ... rest of your original code ...
})();