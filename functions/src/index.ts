import { setGlobalOptions } from "firebase-functions/v2";
import { REGION } from "./config";
setGlobalOptions({ region: REGION });

export * from "./accounts";
export * from "./interactions";
export * from "./competitions";
export * from "./content";
