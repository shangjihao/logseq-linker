import React from "react";

let _visible = logseq.isMainUIVisible;

const subscribeToUIVisible = (onChange: () => void) => {
  const handler = ({ visible }: { visible: boolean }) => {
    _visible = visible;
    onChange();
  };
  logseq.on("ui:visible:changed", handler);
  return () => {
    logseq.off("ui:visible:changed", handler);
  };
};

export const useAppVisible = () => {
  return React.useSyncExternalStore(subscribeToUIVisible, () => _visible);
};
