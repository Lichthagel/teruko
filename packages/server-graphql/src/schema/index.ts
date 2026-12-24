import { builder } from "./builder.js";

import "./Mutation/index.js";
import "./Query/index.js";
import "./Subscription/index.js";
import "./Tag.js";
import "./TagCategory.js";
import "./maintenance/index.js";

export default builder.toSchema();
