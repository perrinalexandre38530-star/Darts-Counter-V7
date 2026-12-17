import { useSyncExternalStore } from "react";
import { getKidsVisible, subscribeKidsVisible } from "./visibility";
export function useKidsVisible() {
  return useSyncExternalStore(subscribeKidsVisible, getKidsVisible, () => false);
}
