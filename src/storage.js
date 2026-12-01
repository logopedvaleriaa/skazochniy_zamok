export function read(key) {
  try { return JSON.parse(localStorage.getItem(key)) } catch { return null }
}

export function write(key, data) {
  try { localStorage.setItem(key, JSON.stringify(data)) } catch { /* Play remains available with storage disabled. */ }
}
