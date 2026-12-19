@echo off
rem Builds report.pdf with pdflatex + bibtex (MiKTeX or TeX Live; MiKTeX auto-installs missing packages).
cd /d "%~dp0"
pdflatex -interaction=nonstopmode -jobname=report main.tex >nul
bibtex report
pdflatex -interaction=nonstopmode -jobname=report main.tex >nul
pdflatex -interaction=nonstopmode -halt-on-error -jobname=report main.tex
