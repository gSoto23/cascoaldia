import { base } from './base.js';

/** One for each account: they all share the storage of the browser. */
const TOKEN = `worker-token${base}`;
/** Of who asked to join, until they choose their PIN. */
const JOIN = `join-token${base}`;
/** Whose phone it is, so that the next time only the PIN is asked. */
const ID_NUMBER = `worker-id${base}`;
/** Where to go back when the manager lent their own phone. */
const RETURN_TO = 'return-to';

/** A lent phone forgets the person when the tab closes. */
const storage = () => (sessionStorage.getItem(RETURN_TO) ? sessionStorage : localStorage);

export const profileToken = () => storage().getItem(TOKEN) ?? '';

export function keepToken(token: string) {
  storage().setItem(TOKEN, token);
}

export const forgetToken = () => {
  storage().removeItem(TOKEN);
};

export const joinToken = () => storage().getItem(JOIN) ?? '';
export const keepJoin = (token: string) => {
  storage().setItem(JOIN, token);
};
export const forgetJoin = () => {
  storage().removeItem(JOIN);
};

export const knownIdNumber = () => storage().getItem(ID_NUMBER) ?? '';
export const keepIdNumber = (idNumber: string) => {
  storage().setItem(ID_NUMBER, idNumber);
};
export const forgetIdNumber = () => {
  storage().removeItem(ID_NUMBER);
};

export const lend = (returnTo: string) => {
  sessionStorage.setItem(RETURN_TO, returnTo);
};
export const lentFrom = () => sessionStorage.getItem(RETURN_TO);
export const endLoan = () => {
  for (const key of [TOKEN, JOIN, ID_NUMBER]) sessionStorage.removeItem(key);
  sessionStorage.removeItem(RETURN_TO);
};
