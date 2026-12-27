import { backend } from "./lib/supabase/config.ts";
import {
  PHASE_DEVELOPMENT_SERVER,
  PHASE_PRODUCTION_BUILD,
  PHASE_PRODUCTION_SERVER,
} from "next/constants.js";

export default function config(phase) {
  if (
    [
      PHASE_DEVELOPMENT_SERVER,
      PHASE_PRODUCTION_BUILD,
      PHASE_PRODUCTION_SERVER,
    ].includes(phase)
  )
    backend(process.env, phase !== PHASE_DEVELOPMENT_SERVER);
  return {
    devIndicators: false,
    // Shows the mock posts in demo/ on the site. Delete this line to remove them (lib/server/mock.ts).
    env: { MOCK_POSTS: "true" },
    async rewrites() {
      return [{ source: "/:path*", destination: "/" }];
    },
  };
}
