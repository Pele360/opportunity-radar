import { Tiktoken } from "js-tiktoken/lite";
import o200k from "js-tiktoken/ranks/o200k_base";
const enc = new Tiktoken(o200k);
window.o200kCount = (s) => enc.encode(s).length;
window.dispatchEvent(new Event("o200k-ready"));
