import { useViewerInteractiveBridge } from "./useViewerInteractiveBridge";

// V245: isolate the multi-hook Samsung/Viewer bridge from App's long-lived
// hook sequence. React Fast Refresh can remount this component independently
// without reusing an incompatible App hook list after a live StackBlitz patch.
export type ViewerInteractiveBridgeHostProps = Parameters<typeof useViewerInteractiveBridge>[0];

export function ViewerInteractiveBridgeHost(props: ViewerInteractiveBridgeHostProps) {
  useViewerInteractiveBridge(props);
  return null;
}
