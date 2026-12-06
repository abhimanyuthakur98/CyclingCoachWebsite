import type { NextApiRequest, NextApiResponse } from "next";
import { handler } from "@/lib/api";
// Keep the original stream for bounded JSON reads and Apple's form-post callback.
export const config = { api: { bodyParser: false } };
export default function api(req: NextApiRequest, res: NextApiResponse) {
  return handler(req, res);
}
