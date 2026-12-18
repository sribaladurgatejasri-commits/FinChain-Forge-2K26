const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function ready() {
  for (let i=0;i<45;i++) {
    try {
      const response = await fetch("http://127.0.0.1:5173/api/health", {signal:AbortSignal.timeout(3500)});
      const h = await response.json();
      if (h.api==="ok" && h.ai==="ok" && h.chain==="ok" &&
          (h.ipfs.provider!=="kubo" || h.ipfs.status==="ok")) {
        console.log("FinChain ready");
        return;
      }
    } catch {}
    await delay(1000);
  }
  console.error("Startup timed out. Check the service windows and IPFS.");
  process.exitCode=1;
}
ready();
