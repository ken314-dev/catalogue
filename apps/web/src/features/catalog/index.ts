// Interface publique de la fonctionnalité : seul ce fichier est importé par le reste du site.
export { CategoryPicker } from "./CategoryPicker";
export { EventPicker } from "./EventPicker";
export { ThemePicker } from "./ThemePicker";
export { formatDate, type CatalogEvent, type Category, type Theme } from "./types";
export { getEvent, getTheme, listCategories, searchEvents, searchThemes } from "./catalogApi";
