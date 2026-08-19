# The graph owns reference review state

Ignored-reference decisions belong to the graph so they remain available when the graph is backed up, versioned, or moved. We therefore prefer graph-owned state over device-local plugin settings, while explicitly leaving concurrent multi-device editing and semantic conflict resolution out of scope.
