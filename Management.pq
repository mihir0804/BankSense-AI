let
  Source = Csv.Document(Web.Contents("https://mihir0804.github.io/BankSense-AI/management.csv"),[Delimiter=",",Encoding=65001,QuoteStyle=QuoteStyle.Csv]),
  Headers = Table.PromoteHeaders(Source),
  Typed = Table.TransformColumnTypes(Headers,{{"Date",type date},{"Company",type text},{"Received",Int64.Type},{"Ridge",type number},{"Weekday",type number},{"LastWeek",type number},{"Blend",type number},{"Flag",Int64.Type},{"LeadingIssue",type text},{"PeriodEnd",type date}},"en-US"),
  Valid = if Table.RowCount(Typed)=0 or Table.RowCount(Table.Distinct(Typed,{"Date","Company"}))<>Table.RowCount(Typed) then error "Empty or duplicate company-days" else Typed
in
  Valid
