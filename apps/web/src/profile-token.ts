const TOKEN = 'worker-token';
const PLANT = 'worker-plant';
/** Where to go back when the manager lent their own phone. */
const RETURN_TO = 'return-to';

/** A lent phone forgets the person when the tab closes. */
const storage = () => (sessionStorage.getItem(RETURN_TO) ? sessionStorage : localStorage);

export const profileToken = () => storage().getItem(TOKEN) ?? '';

export function keepToken(token: string) {
  storage().setItem(TOKEN, token);
  keepPlant(plantOf(token));
}

export const forgetToken = () => {
  storage().removeItem(TOKEN);
};

/** A token starts with the id of its company. */
export const plantOf = (token: string) => token.split('.')[0] ?? '';

/** From the address of the plant, or the last one this phone used. */
export const currentPlant = () =>
  new URLSearchParams(location.search).get('planta') ?? localStorage.getItem(PLANT) ?? '';

export const keepPlant = (plant: string) => {
  localStorage.setItem(PLANT, plant);
};

export const plantAddress = (plant: string) => `${location.origin}/perfil?planta=${plant}`;

export const lend = (returnTo: string) => {
  sessionStorage.setItem(RETURN_TO, returnTo);
};
export const lentFrom = () => sessionStorage.getItem(RETURN_TO);
export const endLoan = () => {
  sessionStorage.removeItem(TOKEN);
  sessionStorage.removeItem(RETURN_TO);
};
