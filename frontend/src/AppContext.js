import { createContext, useContext } from 'react';

// What every page may need: the category list, the chosen month, the months
// that have data, the "add transaction" drawer and the short message (toast).
export const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);
