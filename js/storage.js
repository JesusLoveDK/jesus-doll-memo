// 브라우저 저장소를 감싼 것. 저장소를 쓸 수 없는 브라우저(사생활 보호 모드 등)에서도 오류 없이 지나간다.
// 키 이름은 js/config.js의 KEYS에 있다.

export const LS = {  // localStorage: 브라우저를 닫아도 남는다
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch { /* 저장소를 쓸 수 없음 */ } },
  json(k) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch { return null; } },
};

export const SS = {  // sessionStorage: 창을 닫으면 사라진다
  get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); return true; } catch { return false; } },
};
