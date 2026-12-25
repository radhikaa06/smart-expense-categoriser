import { createContext, useContext } from 'react';

// What every page may need: the category list, the chosen month, the months
// that have data, the drawers for a transaction and a category, and the short
// message (toast).
export const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);
