// `npm run licences`: writes the licences the game shows, from the list. Run it when a library is updated or added.
import { writeFileSync } from "node:fs";
import { LICENCES_FILE, licencesText } from "./list.ts";

writeFileSync(LICENCES_FILE, licencesText());
