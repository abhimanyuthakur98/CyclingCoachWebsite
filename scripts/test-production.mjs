import { spawn } from "node:child_process";
const child = spawn(
  process.execPath,
  ["--test", "tests/api.test.js", "tests/vercel.test.js"],
  {
    stdio: "inherit",
    env: { ...process.env, TEST_PRODUCTION: "1" },
  },
);
child.on("exit", (code) => process.exit(code ?? 1));
child.on("error", (error) => {
  console.error(error);
  process.exit(1);
});
