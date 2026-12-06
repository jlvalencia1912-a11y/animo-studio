import { useEffect } from "react";
import { useAppStore } from "../store";

export function useTimer() {
  const { tick } = useAppStore();

  useEffect(() => {
    const interval = setInterval(() => {
      tick();
    }, 1000);
    return () => clearInterval(interval);
  }, [tick]);
}
