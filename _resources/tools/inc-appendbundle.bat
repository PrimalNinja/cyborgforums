ECHO ON

ECHO %1 

ECHO OFF

REM one file onto the end of a bundle, then a line break: a file that ends without one (or in a // comment) must not run into the next
type %1 >>%2
type bundle-newline.txt >>%2
