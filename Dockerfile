FROM mcr.microsoft.com/dotnet/sdk:11.0 AS bau
WORKDIR /quelle
COPY . .
RUN dotnet publish Krawallkiste.csproj -c Release -o /fertig

FROM mcr.microsoft.com/dotnet/aspnet:11.0
WORKDIR /app
COPY --from=bau /fertig .
# Hoster wie Render geben den Port über PORT vor, sonst gilt 5151.
EXPOSE 5151
ENTRYPOINT ["dotnet", "Krawallkiste.dll"]
