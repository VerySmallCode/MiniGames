// Mirrored pairs start on separate rows with clear paths across the arena.
const bigSnakeArena = {
  width:96, height:54, length:8, minFood:16,
  spawn:Array.from({length:32}, (_, i) => {
    const pair = Math.floor(i/2);
    const x = 10 + pair*13 % 23;
    const y = 3 + 3*((pair*7 + 3) % 16);
    return i%2 ? [95-x,53-y,2] : [x,y,0];
  })
};
