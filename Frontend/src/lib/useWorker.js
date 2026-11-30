import { useEffect, useState } from "react";
import { api } from "./api.js";

// Loads one worker (seeded or joined) from the backend directory.
export function useWorker(id) {
  const [state, setState] = useState({ worker: null, loading: true });
  useEffect(() => {
    let active = true;
    setState({ worker: null, loading: true });
    api(`/api/workers/${encodeURIComponent(id)}`)
      .then((result) => { if (active) setState({ worker: result.worker, loading: false }); })
      .catch(() => { if (active) setState({ worker: null, loading: false }); });
    return () => { active = false; };
  }, [id]);
  return state;
}
