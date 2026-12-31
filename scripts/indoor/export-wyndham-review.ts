// INDOOR
import { wyndhamReviewGraph } from '../../src/lib/indoor/wyndhamNavigation'
// Emit only the blocked review graph, never the simulation's access assumptions.
console.log(JSON.stringify(wyndhamReviewGraph(), null, 2))
