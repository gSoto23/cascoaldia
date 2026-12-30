import { base } from './base.js';

/** One for each account: they all share the storage of the browser. */
const TOKEN = `worker-token${base}`;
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

export const lend = (returnTo: string) => {
  sessionStorage.setItem(RETURN_TO, returnTo);
};
export const lentFrom = () => sessionStorage.getItem(RETURN_TO);
export const endLoan = () => {
  sessionStorage.removeItem(TOKEN);
  sessionStorage.removeItem(RETURN_TO);
};
