// Geliştirici araçları (P paneli, 0 serbest kamera) yalnız yerelde açık; yayındaki oyunda hile olurdu. Node testinde de açık.
export const DEV = ['localhost', '127.0.0.1', undefined].includes(globalThis.location?.hostname);
