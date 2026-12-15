using Windows.Security.Credentials.UI;
using System.Globalization;
using Windows.Security.Credentials.UI;

if (args.Length != 1 || !long.TryParse(args[0], NumberStyles.Integer, CultureInfo.InvariantCulture, out long hwndValue))
{
    Console.Error.WriteLine("Invalid window handle.");
    return 2;
}

try
{
    var result = await UserConsentVerifierInterop.RequestVerificationForWindowAsync(
        new IntPtr(hwndValue),
        "Confirmez votre identité pour vous connecter à GESTION PRO.");

    Console.WriteLine(result.ToString());
    return 0;
}
catch (Exception ex)
{
    Console.Error.WriteLine(ex.Message);
    return 2;
}
