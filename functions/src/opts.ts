import { CallableOptions } from "firebase-functions/v2/https";
import { REGION } from "./config";

// App Check يُفرض في الإنتاج عند ضبط ENFORCE_APP_CHECK=true في functions/.env
export const callOpts: CallableOptions = {
  region: REGION,
  enforceAppCheck: process.env.ENFORCE_APP_CHECK === "true",
  memory: "256MiB",
  maxInstances: 20,
};
